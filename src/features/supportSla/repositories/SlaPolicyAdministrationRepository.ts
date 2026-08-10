import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_SEVERITY_LIST_TITLE,
  ENV_TSS_SLA_DEFINITIONS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import {
  TICKET_SEVERITIES,
  type TicketSeverity,
} from "@features/supportCore";

import type { ISlaPolicyAdministrationRepository } from "../integration/SharePointSlaAdministrationDataSource";
import type {
  ISlaPolicyAdministrationRecord,
  SlaPolicyLifecycleStatus,
} from "../models/ISlaPolicyAdministration";
import {
  buildSlaCodeVersion,
  normalizeSlaCode,
  SlaCodeVersionConflictError,
} from "../services/SlaCodeVersionPolicy";

interface ILookupValue {
  Id: number;
  SeverityCode?: string;
  Level?: string;
  Title?: string;
}

type ISlaDefinitionItem = Record<
  string,
  string | number | boolean | ILookupValue | undefined
>;

const DEFAULT_PRIORITY = 100;

/**
 * Administration repository for the live TSS_SLADefinitions schema.
 *
 * Publishing always appends a new item. SlaCodeVersion is the immutable,
 * unique version key; a Published item is never updated in place.
 */
export default class SlaPolicyAdministrationRepository
  extends ListRepository
  implements ISlaPolicyAdministrationRepository {
  private inFlightGetAll?: Promise<readonly ISlaPolicyAdministrationRecord[]>;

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
    const items = await this.getAllItems<ISlaDefinitionItem>(
      this.listTitle(),
      {
        select: [
          "Id",
          "Title",
          "SlaCode",
          "SlaCodeVersion",
          "VersionSLA",
          `${severityField}/Id`,
          `${severityField}/SeverityCode`,
          `${severityField}/Level`,
          `${severityField}/Title`,
          `${calendarField}/Id`,
          "ResponseMinutes",
          "OnsiteMinutes",
          "WorkaroundMinutes",
          "ResolutionMinutes",
          "Status",
          "Created",
        ],
        expand: [severityField, calendarField],
        orderBy: [
          { field: "SlaCode" },
          { field: "VersionSLA", ascending: false },
        ],
        top: 200,
      },
    );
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
    const item = await this.getItemById<ISlaDefinitionItem>(
      this.listTitle(),
      id,
      {
        select: [
          "Id",
          "Title",
          "SlaCode",
          "SlaCodeVersion",
          "VersionSLA",
          "SeverityId/Id",
          "SeverityId/SeverityCode",
          "SeverityId/Level",
          "SeverityId/Title",
          "CalendarId/Id",
          "ResponseMinutes",
          "OnsiteMinutes",
          "WorkaroundMinutes",
          "ResolutionMinutes",
          "Status",
          "Created",
        ],
        expand: ["SeverityId", "CalendarId"],
      },
    );
    return item ? this.map(item) : undefined;
  }

  public async getVersionsByCode(
    code: string,
  ): Promise<readonly ISlaPolicyAdministrationRecord[]> {
    const normalizedCode = normalizeSlaCode(code);
    const escapedCode = this.escapeODataValue(normalizedCode);
    const items = await this.getAllItems<ISlaDefinitionItem>(
      this.listTitle(),
      {
        select: [
          "Id",
          "Title",
          "SlaCode",
          "SlaCodeVersion",
          "VersionSLA",
          "SeverityId/Id",
          "SeverityId/SeverityCode",
          "SeverityId/Level",
          "SeverityId/Title",
          "CalendarId/Id",
          "ResponseMinutes",
          "OnsiteMinutes",
          "WorkaroundMinutes",
          "ResolutionMinutes",
          "Status",
          "Created",
        ],
        expand: ["SeverityId", "CalendarId"],
        filter: `SlaCode eq '${escapedCode}'`,
        orderBy: [{ field: "VersionSLA", ascending: false }],
        top: 200,
      },
    );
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

  public async getLatestVersionByCode(
    code: string,
  ): Promise<ISlaPolicyAdministrationRecord | undefined> {
    const normalizedCode = normalizeSlaCode(code);
    const escapedCode = this.escapeODataValue(normalizedCode);
    const result = await this.getItems<ISlaDefinitionItem>(
      this.listTitle(),
      {
        select: [
          "Id",
          "Title",
          "SlaCode",
          "SlaCodeVersion",
          "VersionSLA",
          "SeverityId/Id",
          "SeverityId/SeverityCode",
          "SeverityId/Level",
          "SeverityId/Title",
          "CalendarId/Id",
          "ResponseMinutes",
          "OnsiteMinutes",
          "WorkaroundMinutes",
          "ResolutionMinutes",
          "Status",
          "Created",
        ],
        expand: ["SeverityId", "CalendarId"],
        filter: `SlaCode eq '${escapedCode}'`,
        orderBy: [{ field: "VersionSLA", ascending: false }],
        top: 1,
      },
    );
    return result.items[0] ? this.map(result.items[0]) : undefined;
  }

  public async existsByVersionKey(versionKey: string): Promise<boolean> {
    const escapedVersionKey = this.escapeODataValue(versionKey);
    const result = await this.getItems<ISlaDefinitionItem>(
      this.listTitle(),
      {
        select: ["Id"],
        filter: `SlaCodeVersion eq '${escapedVersionKey}'`,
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
    const versionKey = buildSlaCodeVersion(
      normalizedPolicy.code,
      normalizedPolicy.version,
    );
    if (await this.existsByVersionKey(versionKey)) {
      throw new SlaCodeVersionConflictError(versionKey);
    }

    let created: { Id?: number };
    const severityId = await this.resolveSeverityId(normalizedPolicy.severity);
    try {
      created = await this.addItem<{ Id?: number }>(this.listTitle(), {
        SlaCode: normalizedPolicy.code,
        SlaCodeVersion: versionKey,
        VersionSLA: normalizedPolicy.version,
        SeverityIdId: severityId,
        CalendarIdId: normalizedPolicy.businessCalendarId,
        ResponseMinutes: normalizedPolicy.responseMinutes,
        OnsiteMinutes: normalizedPolicy.onsiteMinutes,
        WorkaroundMinutes: normalizedPolicy.workaroundMinutes,
        ResolutionMinutes: normalizedPolicy.resolutionMinutes,
        Status: normalizedPolicy.status,
      });
    } catch (caught) {
      if (this.isUniqueConstraintError(caught)) {
        throw new SlaCodeVersionConflictError(versionKey);
      }
      throw caught;
    }
    if (!created.Id) {
      throw new Error("SharePoint did not return the published SLA ID.");
    }
    return {
      ...normalizedPolicy,
      id: created.Id,
      severityId,
      status: normalizedPolicy.status,
    };
  }

  public async archive(id: number): Promise<void> {
    this.ensurePositiveId(id);
    const item = await this.getItemById<ISlaDefinitionItem>(
      this.listTitle(),
      id,
      { select: ["Id", "Status"] },
    );
    if (!item) throw new Error(`SLA policy #${id} was not found.`);
    await this.updateItem(this.listTitle(), id, { Status: "Archived" });
  }

  public async updateDraft(
    policy: ISlaPolicyAdministrationRecord,
  ): Promise<ISlaPolicyAdministrationRecord> {
    this.ensurePositiveId(policy.id);
    if (policy.status === "Archived") {
      throw new Error("Archived SLA versions cannot be updated.");
    }
    this.validatePolicy(policy);
    await this.updateItem(this.listTitle(), policy.id, {
      SlaCode: normalizeSlaCode(policy.code),
      SlaCodeVersion: buildSlaCodeVersion(policy.code, policy.version),
      VersionSLA: policy.version,
      SeverityIdId: await this.resolveSeverityId(policy.severity),
      CalendarIdId: policy.businessCalendarId,
      ResponseMinutes: policy.responseMinutes,
      OnsiteMinutes: policy.onsiteMinutes,
      WorkaroundMinutes: policy.workaroundMinutes,
      ResolutionMinutes: policy.resolutionMinutes,
      Status: policy.status,
    });
    const updated = await this.getById(policy.id);
    if (!updated) throw new Error("Updated SLA draft could not be reloaded.");
    return updated;
  }

  private map(item: ISlaDefinitionItem): ISlaPolicyAdministrationRecord {
    const severity = this.severity(item.SeverityId);
    const calendarId = this.lookupId(item.CalendarId);
    const status = this.status(item.Status);
    const code = this.requiredString(item.SlaCode, "SlaCode");
    return {
      id: this.requiredNumber(item.Id, "Id"),
      code,
      // Title is optional in TSS_SLADefinitions. The business identity and
      // lookup display value are SlaCode, so a new SLA must not duplicate it
      // into Title.
      name: code,
      severityId: severity.id,
      severity: severity.level,
      calendarType: calendarId ? "BusinessHours" : "AlwaysOn",
      businessCalendarId: calendarId,
      responseMinutes: this.requiredNumber(
        item.ResponseMinutes,
        "ResponseMinutes",
      ),
      onsiteMinutes: this.optionalNumber(item.OnsiteMinutes),
      workaroundMinutes: this.optionalNumber(item.WorkaroundMinutes),
      resolutionMinutes: this.optionalNumber(item.ResolutionMinutes),
      effectiveFrom: this.dateOnly(item.Created),
      priority: DEFAULT_PRIORITY,
      isDefault: false,
      version: this.requiredNumber(item.VersionSLA, "VersionSLA"),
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
    if (!Number.isInteger(policy.version) || policy.version <= 0) {
      throw new Error("SLA version must be a positive integer.");
    }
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
    const code = typeof value === "object" && value
      ? value.Level || value.SeverityCode || value.Title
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
      ? this.optionalNumber(value.Id)
      : undefined;
  }

  private dateOnly(value: ISlaDefinitionItem[string]): string {
    if (typeof value !== "string" || !value.trim()) {
      return "1970-01-01";
    }
    return value.slice(0, 10);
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

  private isUniqueConstraintError(caught: unknown): boolean {
    if (!(caught instanceof Error)) return false;
    return /unique|duplicate|enforceuniquevalues/i.test(
      caught.message,
    );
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
