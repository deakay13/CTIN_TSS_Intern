import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_SEVERITY_LIST_TITLE,
  ENV_TSS_SLA_DEFINITIONS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";
import {
  TICKET_SEVERITIES,
  type TicketSeverity,
} from "@features/supportCore";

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
  SeverityCode?: string;
  Level?: string;
  Title?: string;
}

type ISlaDefinitionItem = Record<string, unknown>;

const DEFAULT_PRIORITY = 100;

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
  private effectiveSchemaReady?: boolean;

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getAll():
    Promise<readonly ISlaPolicyAdministrationRecord[]> {
    if (this.inFlightGetAll) return this.inFlightGetAll;
    const request = this.loadAll();
    this.inFlightGetAll = request;
    request.then(
      () => { if (this.inFlightGetAll === request) this.inFlightGetAll = undefined; },
      () => { if (this.inFlightGetAll === request) this.inFlightGetAll = undefined; },
    );
    return request;
  }

  private async loadAll():
    Promise<readonly ISlaPolicyAdministrationRecord[]> {
    const severityField = "SeverityId";
    const calendarField = "CalendarId";
    let items: ISlaDefinitionItem[];
    try {
      items = await this.getAllItems<ISlaDefinitionItem>(
        this.listTitle(),
        {
          select: this.definitionSelect(true),
          expand: [severityField, calendarField],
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
          expand: [severityField, calendarField],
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
          expand: ["SeverityId", "CalendarId"],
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
          expand: ["SeverityId", "CalendarId"],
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
          expand: ["SeverityId", "CalendarId"],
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
          expand: ["SeverityId", "CalendarId"],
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
    const severityId = await this.resolveSeverityId(normalizedPolicy.severity);
    const created = await this.addItem<{ Id?: number }>(this.listTitle(), {
      SlaCode: normalizedPolicy.code,
      Description: normalizedPolicy.description || null,
      SeverityIdId: severityId,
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
      SeverityIdId: await this.resolveSeverityId(policy.severity),
      CalendarIdId: policy.businessCalendarId,
      ResponseMinutes: policy.responseMinutes,
      OnsiteHours: minutesToHours(policy.onsiteMinutes),
      WorkaroundHours: minutesToHours(policy.workaroundMinutes),
      ResolutionDays: minutesToDays(policy.resolutionMinutes),
      EffectiveFrom: policy.effectiveFrom,
      EffectiveTo: policy.effectiveTo || null,
      Status: policy.status,
    }, policy.etag);
    const updated = await this.getById(policy.id);
    if (!updated) throw new Error("Updated SLA draft could not be reloaded.");
    return updated;
  }

  private map(item: ISlaDefinitionItem): ISlaPolicyAdministrationRecord {
    const severity = this.severity(item.SeverityId);
    const calendarId = this.lookupId(item.CalendarId);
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
      description: this.optionalString(item.Description),
      severityId: severity.id,
      severity: severity.level,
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
      priority: DEFAULT_PRIORITY,
      isDefault: false,
      revisionLabel,
      version: this.compatibilityVersion(revisionLabel),
      etag: this.etag(item),
      status,
    };
  }

  private async resolveSeverityId(severity: TicketSeverity): Promise<number> {
    if (!ENV_TSS_SEVERITY_LIST_TITLE) {
      throw new Error("TSS_SEVERITY_LIST_TITLE is not configured.");
    }
    const escaped = severity.replace(/'/g, "''");
    const result = await this.getItems<Record<string, number | string>>(
      ENV_TSS_SEVERITY_LIST_TITLE,
      {
        select: ["Id", "Level"],
        filter: `Level eq '${escaped}'`,
        top: 2,
      },
    );
    if (
      result.items.length !== 1 ||
      typeof result.items[0].Id !== "number"
    ) {
      throw new Error(`Severity '${severity}' could not be resolved.`);
    }
    return result.items[0].Id;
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

  private severity(
    value: ISlaDefinitionItem[string],
  ): { id: number; level: TicketSeverity } {
    const lookup = typeof value === "object" && value
      ? value as ILookupValue
      : undefined;
    const code = lookup
      ? lookup.Level || lookup.SeverityCode || lookup.Title
      : undefined;
    const id = this.lookupId(value);
    if (id !== undefined) {
      if (typeof code === "string" && TICKET_SEVERITIES.indexOf(code as TicketSeverity) >= 0) {
        return { id, level: code as TicketSeverity };
      }
      return { id, level: "UNKNOWN" as TicketSeverity };
    }
    throw new Error("SLA definition has an invalid SeverityId lookup.");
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

  private optionalString(value: unknown): string | undefined {
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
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
      "SeverityId/Id",
      "SeverityId/SeverityCode",
      "SeverityId/Level",
      "SeverityId/Title",
      "CalendarId/Id",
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
