import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";
import ListRepository from "@core/repositories/ListRepository";

import {
  REPORT_SAVED_VIEW_FIELDS,
  REPORT_SAVED_VIEW_LIST,
  REPORT_SAVED_VIEW_PAGE_SIZE,
} from "../config/reportSavedViewSharePointSchema";
import {
  REPORT_TYPES,
  type ReportType,
  type IReportSavedView,
  type IReportSavedViewAccess,
  type IReportSavedViewDraft,
} from "../domain/models/ReportSavedView";
import type { IReportSavedViewRepository } from "./interfaces/IReportSavedViewRepository";
import ReportSavedViewMapper from "./ReportSavedViewMapper";

const SAVED_VIEW_SELECT = [
  REPORT_SAVED_VIEW_FIELDS.id,
  REPORT_SAVED_VIEW_FIELDS.viewName,
  `${REPORT_SAVED_VIEW_FIELDS.owner}/EMail`,
  REPORT_SAVED_VIEW_FIELDS.reportType,
  REPORT_SAVED_VIEW_FIELDS.filterJson,
  REPORT_SAVED_VIEW_FIELDS.sharedScope,
];

const SAVED_VIEW_EXPAND = [REPORT_SAVED_VIEW_FIELDS.owner];

type SavedViewDraft = Omit<IReportSavedViewDraft, "query"> & {
  readonly filterJson: string;
};

type SavedViewRepositoryErrorCode =
  | "FORBIDDEN"
  | "SAVED_VIEW_CONFLICT"
  | "SAVED_VIEW_CONTINUATION_REPEATED"
  | "SAVED_VIEW_NAME_NOT_UNIQUE"
  | "SAVED_VIEW_NOT_FOUND"
  | "SAVED_VIEW_READ_FAILED"
  | "SAVED_VIEW_REQUEST_INVALID"
  | "SAVED_VIEW_SOURCE_INVALID"
  | "SAVED_VIEW_WRITE_FAILED";

interface IValidatedSavedViewDraft {
  readonly viewName: string;
  readonly reportType: ReportType;
  readonly filterJson: string;
  readonly sharedScope: string | null;
}

class SavedViewRepositoryError extends Error {
  public constructor(message: SavedViewRepositoryErrorCode) {
    super(message);
    Object.setPrototypeOf(this, SavedViewRepositoryError.prototype);
  }
}

export class SharePointReportSavedViewRepository
  extends ListRepository
  implements IReportSavedViewRepository {
  private readonly mapper = new ReportSavedViewMapper();

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async listVisible(access: IReportSavedViewAccess, signal?: AbortSignal): Promise<readonly IReportSavedView[]> {
    return this.sanitizeRead(async () => {
      this.throwIfAborted(signal);
      const ownerId = await this.ensureUser(this.requiredEmail(access?.principalEmail));
      this.throwIfAborted(signal);
      const filter = this.visibleFilter(ownerId, access.visibleSharedScopes);
      const first = await this.getItems<Record<string, unknown>>(REPORT_SAVED_VIEW_LIST, {
        select: SAVED_VIEW_SELECT,
        expand: SAVED_VIEW_EXPAND,
        filter,
        orderBy: [
          { field: REPORT_SAVED_VIEW_FIELDS.viewName, ascending: true },
          { field: REPORT_SAVED_VIEW_FIELDS.id, ascending: true },
        ],
        top: REPORT_SAVED_VIEW_PAGE_SIZE,
      }, signal);
      const rows = [...first.items];
      const seen = new Set<string>();
      let nextLink = first.nextLink;
      while (nextLink) {
        if (seen.has(nextLink)) this.fail("SAVED_VIEW_CONTINUATION_REPEATED");
        seen.add(nextLink);
        const page = await this.getItemsByUrl<Record<string, unknown>>(nextLink, signal);
        rows.push(...page.items);
        nextLink = page.nextLink;
      }
      return rows.map((row) => this.mapRow(row));
    });
  }

  public async findOwnerName(ownerEmail: string, viewName: string, signal?: AbortSignal): Promise<IReportSavedView | undefined> {
    return this.sanitizeRead(async () => {
      this.throwIfAborted(signal);
      const ownerId = await this.ensureUser(this.requiredEmail(ownerEmail));
      const result = await this.getItems<Record<string, unknown>>(REPORT_SAVED_VIEW_LIST, {
        select: SAVED_VIEW_SELECT,
        expand: SAVED_VIEW_EXPAND,
        filter: `${REPORT_SAVED_VIEW_FIELDS.owner}Id eq ${ownerId} and ${REPORT_SAVED_VIEW_FIELDS.viewName} eq '${this.escapeODataText(this.requiredText(viewName))}'`,
        orderBy: [{ field: REPORT_SAVED_VIEW_FIELDS.id, ascending: true }],
        top: 2,
      }, signal);
      if (result.nextLink || result.items.length > 1) this.fail("SAVED_VIEW_NAME_NOT_UNIQUE");
      return result.items.length === 0 ? undefined : this.mapRow(result.items[0]);
    });
  }

  public async create(ownerEmail: string, draft: SavedViewDraft, signal?: AbortSignal): Promise<IReportSavedView> {
    try {
      this.throwIfAborted(signal);
      const validatedOwnerEmail = this.requiredEmail(ownerEmail);
      const validatedDraft = this.validateDraft(draft);
      const ownerId = await this.ensureUser(validatedOwnerEmail);
      this.throwIfAborted(signal);
      const created = await this.addItem<{ readonly Id: unknown }>(REPORT_SAVED_VIEW_LIST, this.createPayload(ownerId, validatedDraft));
      this.throwIfAborted(signal);
      const id = this.positiveId(created?.Id);
      return await this.readRequired(id, signal);
    } catch (error) {
      this.rethrow(error, "SAVED_VIEW_WRITE_FAILED");
    }
  }

  public async update(id: number, etag: string, ownerEmail: string, draft: SavedViewDraft, signal?: AbortSignal): Promise<IReportSavedView> {
    try {
      this.throwIfAborted(signal);
      const itemId = this.positiveId(id);
      const requestedEtag = this.requiredText(etag);
      const validatedOwnerEmail = this.requiredEmail(ownerEmail);
      const patch = this.updatePayload(this.validateDraft(draft));
      const existing = await this.readRequired(itemId, signal);
      if (this.normalizeEmail(existing.ownerEmail) !== this.normalizeEmail(validatedOwnerEmail)) {
        this.fail("FORBIDDEN");
      }
      if (existing.etag !== requestedEtag) this.fail("SAVED_VIEW_CONFLICT");
      await this.merge(itemId, requestedEtag, patch, signal);
      return await this.readRequired(itemId, signal);
    } catch (error) {
      this.rethrow(error, "SAVED_VIEW_WRITE_FAILED");
    }
  }

  public async delete(id: number, etag: string, ownerEmail: string, signal?: AbortSignal): Promise<void> {
    try {
      this.throwIfAborted(signal);
      const itemId = this.positiveId(id);
      const requestedEtag = this.requiredText(etag);
      const validatedOwnerEmail = this.requiredEmail(ownerEmail);
      const existing = await this.readRequired(itemId, signal);
      if (this.normalizeEmail(existing.ownerEmail) !== this.normalizeEmail(validatedOwnerEmail)) {
        this.fail("FORBIDDEN");
      }
      const response = await fetchWithRetryAndTimeout(
        this.context.spHttpClient,
        this.buildListItemEndpoint(REPORT_SAVED_VIEW_LIST, itemId),
        "POST",
        {
          headers: {
            Accept: "application/json;odata=verbose",
            "Content-Type": "application/json;odata=verbose",
            "OData-Version": "3.0",
            "IF-MATCH": requestedEtag,
            "X-HTTP-Method": "DELETE",
          },
        },
        undefined,
        signal,
      );
      if (response.status === 412 || response.status === 409) this.fail("SAVED_VIEW_CONFLICT");
      if (!response.ok && response.status !== 404) this.fail("SAVED_VIEW_WRITE_FAILED");
    } catch (error) {
      this.rethrow(error, "SAVED_VIEW_WRITE_FAILED");
    }
  }

  private async readRequired(id: number, signal?: AbortSignal): Promise<IReportSavedView> {
    const row = await this.getItemById<Record<string, unknown>>(REPORT_SAVED_VIEW_LIST, id, {
      select: SAVED_VIEW_SELECT,
      expand: SAVED_VIEW_EXPAND,
    }, signal);
    if (!row) this.fail("SAVED_VIEW_NOT_FOUND");
    return this.mapRow(row);
  }

  private async merge(id: number, etag: string, patch: Record<string, unknown>, signal?: AbortSignal): Promise<void> {
    const entityType = await this.ensureListItemEntityType(REPORT_SAVED_VIEW_LIST);
    this.throwIfAborted(signal);
    const response = await fetchWithRetryAndTimeout(
      this.context.spHttpClient,
      this.buildListItemEndpoint(REPORT_SAVED_VIEW_LIST, id),
      "POST",
      {
        headers: {
          Accept: "application/json;odata=verbose",
          "Content-Type": "application/json;odata=verbose",
          "OData-Version": "3.0",
          "IF-MATCH": etag,
          "X-HTTP-Method": "MERGE",
        },
        body: JSON.stringify({ __metadata: { type: entityType }, ...patch }),
      },
      undefined,
      signal,
    );
    if (response.status === 412 || response.status === 409) this.fail("SAVED_VIEW_CONFLICT");
    if (!response.ok) this.fail("SAVED_VIEW_WRITE_FAILED");
  }

  private validateDraft(draft: SavedViewDraft): IValidatedSavedViewDraft {
    return {
      viewName: this.requiredText(draft?.viewName),
      reportType: this.requiredReportType(draft?.reportType),
      filterJson: this.requiredText(draft?.filterJson),
      sharedScope: this.optionalPayloadText(draft?.sharedScope),
    };
  }

  private createPayload(ownerId: number, draft: IValidatedSavedViewDraft): Record<string, unknown> {
    return {
      [REPORT_SAVED_VIEW_FIELDS.viewName]: draft.viewName,
      [`${REPORT_SAVED_VIEW_FIELDS.owner}Id`]: ownerId,
      [REPORT_SAVED_VIEW_FIELDS.reportType]: draft.reportType,
      [REPORT_SAVED_VIEW_FIELDS.filterJson]: draft.filterJson,
      [REPORT_SAVED_VIEW_FIELDS.sharedScope]: draft.sharedScope,
    };
  }

  private updatePayload(draft: IValidatedSavedViewDraft): Record<string, unknown> {
    return {
      [REPORT_SAVED_VIEW_FIELDS.viewName]: draft.viewName,
      [REPORT_SAVED_VIEW_FIELDS.reportType]: draft.reportType,
      [REPORT_SAVED_VIEW_FIELDS.filterJson]: draft.filterJson,
      [REPORT_SAVED_VIEW_FIELDS.sharedScope]: draft.sharedScope,
    };
  }

  private mapRow(row: Record<string, unknown>): IReportSavedView {
    try {
      return this.mapper.map(row);
    } catch {
      this.fail("SAVED_VIEW_SOURCE_INVALID");
    }
  }

  private visibleFilter(ownerId: number, visibleSharedScopes: readonly string[]): string {
    const ownerClause = `${REPORT_SAVED_VIEW_FIELDS.owner}Id eq ${this.positiveId(ownerId)}`;
    const sharedClauses = Array.from(new Set((visibleSharedScopes ?? [])
      .filter((scope): scope is string => typeof scope === "string" && scope.trim().length > 0)
      .map((scope) => `${REPORT_SAVED_VIEW_FIELDS.sharedScope} eq '${this.escapeODataText(scope)}'`)));
    return sharedClauses.length === 0 ? ownerClause : `(${ownerClause} or ${sharedClauses.join(" or ")})`;
  }

  private escapeODataText(value: string): string {
    return value.replace(/'/g, "''");
  }

  private requiredEmail(value: unknown): string {
    const email = this.requiredText(value).trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) this.fail("SAVED_VIEW_REQUEST_INVALID");
    return email;
  }

  private normalizeEmail(value: string): string {
    return value.trim().toLowerCase();
  }

  private requiredReportType(value: unknown): ReportType {
    if (typeof value !== "string" || REPORT_TYPES.indexOf(value as ReportType) < 0) {
      this.fail("SAVED_VIEW_REQUEST_INVALID");
    }
    return value as ReportType;
  }

  private requiredText(value: unknown): string {
    if (typeof value !== "string" || value.trim().length === 0) this.fail("SAVED_VIEW_REQUEST_INVALID");
    return value;
  }

  private optionalPayloadText(value: unknown): string | null {
    return typeof value === "string" && value.trim().length > 0 ? value : null;
  }

  private positiveId(value: unknown): number {
    if (typeof value !== "number" || !Number.isInteger(value) || value < 1) this.fail("SAVED_VIEW_REQUEST_INVALID");
    return value;
  }

  private throwIfAborted(signal?: AbortSignal): void {
    if (signal?.aborted) {
      const error = new Error("Aborted");
      error.name = "AbortError";
      throw error;
    }
  }

  private async sanitizeRead<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      this.rethrow(error, "SAVED_VIEW_READ_FAILED");
    }
  }

  private rethrow(error: unknown, fallback: SavedViewRepositoryErrorCode): never {
    if (error instanceof SavedViewRepositoryError) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      const abortError = new Error("Aborted");
      abortError.name = "AbortError";
      throw abortError;
    }
    throw new SavedViewRepositoryError(fallback);
  }

  private fail(code: SavedViewRepositoryErrorCode): never {
    throw new SavedViewRepositoryError(code);
  }
}

export default SharePointReportSavedViewRepository;
