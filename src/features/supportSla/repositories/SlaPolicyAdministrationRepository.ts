import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_SLA_DEFINITIONS_LIST_TITLE,
  ENV_TSS_SEVERITY_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";

import type { ISlaPolicyAdministrationRepository } from "../integration/SharePointSlaAdministrationDataSource";
import type {
  ISlaPolicyAdministrationRecord,
  SlaPolicyLifecycleStatus,
} from "../models/ISlaPolicyAdministration";
import { normalizeSlaCode } from "../services/SlaCodePolicy";
import {
  normalizePersistedSlaInstant,
  validateSlaEffectivePeriod,
} from "../services/SlaEffectivePeriodPolicy";
import {
  daysToMinutes,
  hoursToMinutes,
  minutesToDays,
  minutesToHours,
} from "../services/SlaDurationUnitPolicy";

interface ILookupValue {
  Id: number;
}

type ISlaDefinitionItem = Record<string, unknown>;
const SLA_POLICY_CACHE_TTL_MS = 60_000;

const NAMED_HTML_ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  apos: "'",
  gt: ">",
  lt: "<",
  nbsp: " ",
  quot: '"',
};

const toPlainDescription = (value: unknown): string | undefined => {
  if (typeof value !== "string" || !value.trim()) return undefined;

  const withoutMarkup = value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:div|p|li|tr|h[1-6])\s*>/gi, "\n")
    .replace(/<[^>]+>/g, "");
  const decoded = withoutMarkup.replace(
    /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
    (entity, code: string) => {
      if (code.charAt(0) !== "#") return NAMED_HTML_ENTITIES[code.toLowerCase()] || entity;
      const numeric = code.charAt(1).toLowerCase() === "x"
        ? parseInt(code.slice(2), 16)
        : parseInt(code.slice(1), 10);
      return Number.isFinite(numeric) ? String.fromCharCode(numeric) : entity;
    },
  );

  const normalized = decoded
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return normalized || undefined;
};

/**
 * Administration repository for the live TSS_SLADefinitions schema.
 *
 * One logical SLA code is represented by one stable SharePoint item. Updates
 * are guarded by ETag and SharePoint VersionLabel is the revision authority.
 */
export default class SlaPolicyAdministrationRepository
  extends ListRepository
  implements ISlaPolicyAdministrationRepository {
  private inFlightGetAll?: Promise<readonly ISlaPolicyAdministrationRecord[]>;
  private policyCache?: {
    expiresAt: number;
    value: readonly ISlaPolicyAdministrationRecord[];
  };
  private effectiveSchemaReady?: boolean;

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getAll():
    Promise<readonly ISlaPolicyAdministrationRecord[]> {
    const cached = this.policyCache;
    if (cached && cached.expiresAt > Date.now()) return cached.value;
    if (this.inFlightGetAll) return this.inFlightGetAll;
    const request = this.loadAll().then((value) => {
      this.policyCache = {
        expiresAt: Date.now() + SLA_POLICY_CACHE_TTL_MS,
        value,
      };
      return value;
    });
    this.inFlightGetAll = request;
    request.then(
      () => { if (this.inFlightGetAll === request) this.inFlightGetAll = undefined; },
      () => { if (this.inFlightGetAll === request) this.inFlightGetAll = undefined; },
    );
    return request;
  }

  private async loadAll():
    Promise<readonly ISlaPolicyAdministrationRecord[]> {
    const calendarField = "CalendarId";
    let items: ISlaDefinitionItem[];
    try {
      items = await this.getAllItems<ISlaDefinitionItem>(
        this.listTitle(),
        {
          select: this.definitionSelect(true),
          expand: [calendarField, "SeverityId"],
          orderBy: [
            { field: "SlaCode" },
            { field: "EffectiveFrom", ascending: false },
          ],
          top: 200,
        },
      );
      this.effectiveSchemaReady = true;
    } catch (caught) {
      if (!this.isMissingEffectiveFieldError(caught)) throw caught;
      this.effectiveSchemaReady = false;
      console.warn(
        "[SLA_EFFECTIVE_SCHEMA_NOT_READY] Đang đọc dữ liệu legacy bằng Created; " +
        "không cho phép ghi SLA cho đến khi migration EffectiveFrom/EffectiveTo hoàn tất.",
      );
      items = await this.getAllItems<ISlaDefinitionItem>(
        this.listTitle(),
        {
          select: this.definitionSelect(false),
          expand: [calendarField, "SeverityId"],
          orderBy: [
            { field: "SlaCode" },
            { field: "Created", ascending: false },
          ],
          top: 200,
        },
      );
    }
    return items.reduce<ISlaPolicyAdministrationRecord[]>((policies, item) => {
      try {
        policies.push(this.map(item));
      } catch (caught) {
        // Keep the catalog available while surfacing malformed legacy items in
        // the browser console. Valid rows must not be hidden by one lookup
        // whose display field was changed in SharePoint.
        console.warn("[SLA_DEFINITION_INVALID_ITEM]", JSON.stringify({
          id: item.Id,
          slaCode: item.SlaCode,
          item,
          error: caught instanceof Error
            ? { name: caught.name, message: caught.message, stack: caught.stack }
            : String(caught),
        }));
      }
      return policies;
    }, []);
  }

  public async getById(
    id: number,
  ): Promise<ISlaPolicyAdministrationRecord | undefined> {
    this.ensurePositiveId(id);
    let item: ISlaDefinitionItem | undefined;
    try {
      item = await this.getItemById<ISlaDefinitionItem>(
        this.listTitle(),
        id,
        {
          select: this.definitionSelect(true),
          expand: ["CalendarId", "SeverityId"],
        },
      );
      this.effectiveSchemaReady = true;
    } catch (caught) {
      if (!this.isMissingEffectiveFieldError(caught)) throw caught;
      this.effectiveSchemaReady = false;
      item = await this.getItemById<ISlaDefinitionItem>(
        this.listTitle(),
        id,
        {
          select: this.definitionSelect(false),
          expand: ["CalendarId", "SeverityId"],
        },
      );
    }
    return item ? this.map(item) : undefined;
  }

  public async getVersionsByCode(
    code: string,
  ): Promise<readonly ISlaPolicyAdministrationRecord[]> {
    const normalizedCode = normalizeSlaCode(code);
    const escapedCode = this.escapeODataValue(normalizedCode);
    let items: ISlaDefinitionItem[];
    try {
      items = await this.getAllItems<ISlaDefinitionItem>(
        this.listTitle(),
        {
          select: this.definitionSelect(true),
          expand: ["CalendarId", "SeverityId"],
          filter: `SlaCode eq '${escapedCode}'`,
          orderBy: [{ field: "EffectiveFrom", ascending: false }],
          top: 200,
        },
      );
      this.effectiveSchemaReady = true;
    } catch (caught) {
      if (!this.isMissingEffectiveFieldError(caught)) throw caught;
      this.effectiveSchemaReady = false;
      items = await this.getAllItems<ISlaDefinitionItem>(
        this.listTitle(),
        {
          select: this.definitionSelect(false),
          expand: ["CalendarId", "SeverityId"],
          filter: `SlaCode eq '${escapedCode}'`,
          orderBy: [{ field: "Created", ascending: false }],
          top: 200,
        },
      );
    }
    return items.map((item) => this.map(item));
  }

  public async existsByCode(code: string): Promise<boolean> {
    const escapedCode = this.escapeODataValue(normalizeSlaCode(code));
    const result = await this.getItems<ISlaDefinitionItem>(
      this.listTitle(),
      {
        select: ["Id"],
        filter: `SlaCode eq '${escapedCode}'`,
        top: 1,
      },
    );
    return result.items.length > 0;
  }

  public async publish(
    policy: ISlaPolicyAdministrationRecord,
  ): Promise<ISlaPolicyAdministrationRecord> {
    const normalizedPolicy = {
      ...policy,
      code: normalizeSlaCode(policy.code),
      name: normalizeSlaCode(policy.code),
    };
    this.validatePolicy(normalizedPolicy);
    await this.ensureEffectiveSchemaReadyForWrite();
    const created = await this.addItem<{ Id?: number }>(this.listTitle(), {
      SlaCode: normalizedPolicy.code,
      Description: normalizedPolicy.description || null,
      SeverityIdId: normalizedPolicy.severity
        ? await this.resolveSeverityId(normalizedPolicy.severity)
        : null,
      CalendarIdId: normalizedPolicy.businessCalendarId,
      ResponseMinutes: normalizedPolicy.responseMinutes,
      OnsiteHours: minutesToHours(normalizedPolicy.onsiteMinutes),
      WorkaroundHours: minutesToHours(normalizedPolicy.workaroundMinutes),
      ResolutionDays: minutesToDays(normalizedPolicy.resolutionMinutes),
      EffectiveFrom: normalizedPolicy.effectiveFrom,
      EffectiveTo: normalizedPolicy.effectiveTo || null,
      Status: normalizedPolicy.status,
    });
    if (!created.Id) {
      throw new Error("SharePoint did not return the published SLA ID.");
    }
    this.policyCache = undefined;
    const saved = await this.getById(created.Id);
    if (!saved) throw new Error("Published SLA could not be reloaded.");
    return saved;
  }

  public async archive(id: number): Promise<void> {
    this.ensurePositiveId(id);
    await this.ensureEffectiveSchemaReadyForWrite();
    const item = await this.getItemById<ISlaDefinitionItem>(
      this.listTitle(),
      id,
      { select: ["Id", "Status", "OData__UIVersionString"] },
    );
    if (!item) throw new Error(`SLA policy #${id} was not found.`);
    await this.updateItemWithEtag(id, { Status: "Archived" }, this.etag(item));
    this.policyCache = undefined;
  }

  public async updateDraft(
    policy: ISlaPolicyAdministrationRecord,
  ): Promise<ISlaPolicyAdministrationRecord> {
    this.ensurePositiveId(policy.id);
    if (policy.status === "Archived") {
      throw new Error("Archived SLA versions cannot be updated.");
    }
    this.validatePolicy(policy);
    await this.ensureEffectiveSchemaReadyForWrite();
    await this.updateItemWithEtag(policy.id, {
      SlaCode: normalizeSlaCode(policy.code),
      Description: policy.description || null,
      SeverityIdId: policy.severity
        ? await this.resolveSeverityId(policy.severity)
        : null,
      CalendarIdId: policy.businessCalendarId,
      ResponseMinutes: policy.responseMinutes,
      OnsiteHours: minutesToHours(policy.onsiteMinutes),
      WorkaroundHours: minutesToHours(policy.workaroundMinutes),
      ResolutionDays: minutesToDays(policy.resolutionMinutes),
      EffectiveFrom: policy.effectiveFrom,
      EffectiveTo: policy.effectiveTo || null,
      Status: policy.status,
    }, policy.etag);
    this.policyCache = undefined;
    const updated = await this.getById(policy.id);
    if (!updated) throw new Error("Updated SLA draft could not be reloaded.");
    return updated;
  }

  public async updatePolicySeverity(
    policy: ISlaPolicyAdministrationRecord,
    severity: string,
  ): Promise<ISlaPolicyAdministrationRecord> {
    await this.updateItemWithEtag(
      policy.id,
      { SeverityIdId: await this.resolveSeverityId(severity) },
      policy.etag,
    );
    this.policyCache = undefined;
    const updated = await this.getById(policy.id);
    if (!updated) throw new Error("Không thể tải lại SLA sau khi cập nhật mức độ sự cố.");
    return updated;
  }

  private map(item: ISlaDefinitionItem): ISlaPolicyAdministrationRecord {
    const calendarId = this.lookupId(item.CalendarId);
    const severityId = this.lookupId(item.SeverityId);
    const severity = this.lookupText(item.SeverityId, "Level");
    const status = this.status(item.Status);
    const code = this.requiredString(item.SlaCode, "SlaCode");
    const revisionLabel = this.revisionLabel(item);
    const effectiveFrom = normalizePersistedSlaInstant(
      item.EffectiveFrom || item.Created,
      item.EffectiveFrom ? "EffectiveFrom" : "Created",
    );
    const effectiveTo = item.EffectiveTo
      ? normalizePersistedSlaInstant(item.EffectiveTo, "EffectiveTo")
      : undefined;
    return {
      id: this.requiredNumber(item.Id, "Id"),
      code,
      // Title is optional in TSS_SLADefinitions. The business identity and
      // lookup display value are SlaCode, so a new SLA must not duplicate it
      // into Title.
      name: code,
      description: toPlainDescription(item.Description),
      severity,
      severityId,
      calendarType: calendarId ? "BusinessHours" : "AlwaysOn",
      businessCalendarId: calendarId,
      responseMinutes: this.requiredNumber(
        item.ResponseMinutes,
        "ResponseMinutes",
      ),
      onsiteMinutes: hoursToMinutes(this.optionalNumber(item.OnsiteHours)),
      workaroundMinutes: hoursToMinutes(this.optionalNumber(item.WorkaroundHours)),
      resolutionMinutes: daysToMinutes(this.optionalNumber(item.ResolutionDays)),
      effectiveFrom,
      effectiveTo,
      revisionLabel,
      version: this.compatibilityVersion(revisionLabel),
      etag: this.etag(item),
      status,
    };
  }

  private validatePolicy(policy: ISlaPolicyAdministrationRecord): void {
    if (!policy.code.trim()) {
      throw new Error("SLA code is required.");
    }
    validateSlaEffectivePeriod(policy.effectiveFrom, policy.effectiveTo);
    if (policy.responseMinutes <= 0) {
      throw new Error("Response minutes must be positive.");
    }
    if (!policy.businessCalendarId || policy.businessCalendarId <= 0) {
      throw new Error(
        "The current SharePoint schema requires a business calendar.",
      );
    }
  }

  private status(value: ISlaDefinitionItem[string]):
    SlaPolicyLifecycleStatus {
    if (
      value === "Draft" ||
      value === "Published" ||
      value === "Archived"
    ) {
      return value;
    }
    throw new Error("SLA definition has an invalid Status.");
  }

  private lookupId(value: ISlaDefinitionItem[string]): number | undefined {
    return typeof value === "object" && value
      ? this.optionalNumber((value as ILookupValue).Id)
      : undefined;
  }

  private lookupText(value: ISlaDefinitionItem[string], property: string): string | undefined {
    return typeof value === "object" && value &&
      typeof (value as Record<string, unknown>)[property] === "string"
      ? String((value as Record<string, unknown>)[property]).trim() || undefined
      : undefined;
  }

  private async resolveSeverityId(level: string): Promise<number> {
    if (!ENV_TSS_SEVERITY_LIST_TITLE) throw new Error("TSS_SEVERITY_LIST_TITLE is not configured.");
    const result = await this.getItems<Record<string, unknown>>(ENV_TSS_SEVERITY_LIST_TITLE, {
      select: ["Id", "Level"],
      filter: `Level eq '${this.escapeODataValue(level.trim())}'`,
      top: 2,
    });
    const match = result.items.find((item) => typeof item.Id === "number");
    if (!match) throw new Error(`Không tìm thấy Severity '${level}'.`);
    return match.Id as number;
  }

  private requiredString(
    value: ISlaDefinitionItem[string],
    field: string,
  ): string {
    if (typeof value !== "string" || !value.trim()) {
      throw new Error(`SLA definition field '${field}' is required.`);
    }
    return value;
  }

  private requiredNumber(
    value: ISlaDefinitionItem[string],
    field: string,
  ): number {
    const parsed = this.optionalNumber(value);
    if (parsed === undefined) {
      throw new Error(`SLA definition field '${field}' is required.`);
    }
    return parsed;
  }

  private optionalNumber(value: unknown): number | undefined {
    return typeof value === "number" && Number.isFinite(value)
      ? value
      : undefined;
  }

  private escapeODataValue(value: string): string {
    return value.replace(/'/g, "''");
  }

  private definitionSelect(includeEffectivePeriod: boolean): string[] {
    return [
      "Id",
      "Title",
      "SlaCode",
      "OData__UIVersionString",
      "Created",
      ...(includeEffectivePeriod
        ? ["EffectiveFrom", "EffectiveTo"]
        : []),
      "CalendarId/Id",
      "SeverityId/Id",
      "SeverityId/Level",
      "Description",
      "ResponseMinutes",
      "OnsiteHours",
      "WorkaroundHours",
      "ResolutionDays",
      "Status",
    ];
  }

  private isMissingEffectiveFieldError(caught: unknown): boolean {
    if (!(caught instanceof Error)) return false;
    return /EffectiveFrom|EffectiveTo/i.test(caught.message) &&
      /does not exist|cannot find|not found|InvalidClientQueryException|không tồn tại/i
        .test(caught.message);
  }

  private async ensureEffectiveSchemaReadyForWrite(): Promise<void> {
    if (this.effectiveSchemaReady === false) {
      throw this.effectiveSchemaMigrationError();
    }
    if (this.effectiveSchemaReady === true) return;

    try {
      await this.getItems<ISlaDefinitionItem>(this.listTitle(), {
        select: ["Id", "EffectiveFrom", "EffectiveTo"],
        top: 1,
      });
      this.effectiveSchemaReady = true;
    } catch (caught) {
      if (!this.isMissingEffectiveFieldError(caught)) throw caught;
      this.effectiveSchemaReady = false;
      throw this.effectiveSchemaMigrationError();
    }
  }

  private effectiveSchemaMigrationError(): Error {
    return new Error(
      "Chưa thể lưu SLA vì SharePoint chưa có cột EffectiveFrom/EffectiveTo. " +
      "Hãy hoàn tất migration schema trước khi tạo hoặc cập nhật SLA.",
    );
  }

  private revisionLabel(item: ISlaDefinitionItem): string {
    if (typeof item.OData__UIVersionString === "string" &&
      item.OData__UIVersionString.trim()) {
      return item.OData__UIVersionString.trim();
    }
    throw new Error(
      "SLA definition has no SharePoint VersionLabel.",
    );
  }

  private compatibilityVersion(revisionLabel: string): number {
    const major = Number.parseInt(revisionLabel.split(".")[0], 10);
    if (Number.isInteger(major) && major > 0) return major;
    return 1;
  }

  private etag(item: ISlaDefinitionItem): string | undefined {
    const direct = item["@odata.etag"];
    if (typeof direct === "string" && direct) return direct;
    const metadata = item.__metadata;
    if (metadata && typeof metadata === "object") {
      const value = (metadata as { etag?: unknown }).etag;
      if (typeof value === "string" && value) return value;
    }
    return undefined;
  }

  private async updateItemWithEtag(
    itemId: number,
    values: Record<string, unknown>,
    etag?: string,
  ): Promise<void> {
    if (!etag) {
      throw new Error(
        "Không thể cập nhật SLA vì SharePoint không trả về ETag. Hãy tải lại danh sách.",
      );
    }
    const entityTypeName = await this.ensureListItemEntityType(this.listTitle());
    const response = await fetchWithRetryAndTimeout(
      this.context.spHttpClient,
      this.buildListItemEndpoint(this.listTitle(), itemId),
      "POST",
      {
        headers: {
          Accept: "application/json;odata=verbose",
          "Content-Type": "application/json;odata=verbose",
          "OData-Version": "3.0",
          "IF-MATCH": etag,
          "X-HTTP-Method": "MERGE",
        },
        body: JSON.stringify({
          __metadata: { type: entityTypeName },
          ...values,
        }),
      },
    );
    if (response.status === 412) {
      throw new Error(
        "SLA đã được người khác cập nhật. Hãy tải lại dữ liệu trước khi lưu.",
      );
    }
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(
        `Không thể cập nhật SLA #${itemId}. Mã lỗi ${response.status}. ${detail}`,
      );
    }
  }

  private ensurePositiveId(id: number): void {
    if (!Number.isInteger(id) || id <= 0) {
      throw new Error("SLA policy ID must be a positive integer.");
    }
  }

  private listTitle(): string {
    if (!ENV_TSS_SLA_DEFINITIONS_LIST_TITLE) {
      throw new Error(
        "TSS_SLA_DEFINITIONS_LIST_TITLE is not configured.",
      );
    }
    return ENV_TSS_SLA_DEFINITIONS_LIST_TITLE;
  }
}
