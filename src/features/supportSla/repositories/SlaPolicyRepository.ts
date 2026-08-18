import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_SLA_DEFINITIONS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import {
  TICKET_SEVERITIES,
  type TicketSeverity,
} from "@features/supportCore";

import { SLA_POLICY_FIELDS } from "../config/supportSlaSharePointSchema";
import {
  SLA_CALENDAR_TYPES,
  type ISlaPolicy,
  type SlaCalendarType,
} from "../models/ISlaPolicy";
import { daysToMinutes, hoursToMinutes } from "../services/SlaDurationUnitPolicy";

interface ISeverityLookupValue {
  Id: number;
  SeverityCode: string;
  Level: string;
}

type ISlaPolicyListItem = Record<
  string,
  string | number | boolean | ISeverityLookupValue | undefined
>;

/**
 * @deprecated Legacy schema reader. It is intentionally not exported by the
 * supportSla public API; use SlaPolicyAdministrationRepository instead.
 */
export default class SlaPolicyRepository extends ListRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async findActiveByProjectAndSeverity(
    supportProjectId: number,
    severity: TicketSeverity,
  ): Promise<ISlaPolicy | undefined> {
    const items = await this.getItems<ISlaPolicyListItem>(
      this.getConfiguredListTitle(),
      {
        select: [
          ...Object.values(SLA_POLICY_FIELDS).filter(
            (field) => field !== SLA_POLICY_FIELDS.severityLookup,
          ),
          `${SLA_POLICY_FIELDS.severityLookup}/Id`,
          `${SLA_POLICY_FIELDS.severityLookup}/SeverityCode`,
          `${SLA_POLICY_FIELDS.severityLookup}/Level`,
        ],
        expand: [SLA_POLICY_FIELDS.severityLookup],
        filter: `${SLA_POLICY_FIELDS.supportProjectId} eq ${supportProjectId} and ${SLA_POLICY_FIELDS.severityLookup}/Level eq '${severity}' and ${SLA_POLICY_FIELDS.isActive} eq 1`,
        top: 2,
      },
    );
    if (items.items.length > 1) {
      throw new Error("Multiple active SLA policies match the ticket context.");
    }

    return items.items.length ? this.mapPolicy(items.items[0]) : undefined;
  }

  private getConfiguredListTitle(): string {
    if (!ENV_TSS_SLA_DEFINITIONS_LIST_TITLE) {
      throw new Error("TSS_SLA_DEFINITIONS_LIST_TITLE is not configured.");
    }
    return ENV_TSS_SLA_DEFINITIONS_LIST_TITLE;
  }

  private mapPolicy(item: ISlaPolicyListItem): ISlaPolicy {
    const severity = this.getSeverity(item[SLA_POLICY_FIELDS.severityLookup]);
    return {
      id: this.getRequiredNumber(item, SLA_POLICY_FIELDS.id),
      code: this.getRequiredString(item, SLA_POLICY_FIELDS.code),
      supportProjectId: this.getRequiredNumber(item, SLA_POLICY_FIELDS.supportProjectId),
      severityId: severity.id,
      severity: severity.code,
      severityLevel: severity.level,
      calendarType: this.getCalendarType(item[SLA_POLICY_FIELDS.calendarType]),
      responseMinutes: this.getRequiredNumber(item, SLA_POLICY_FIELDS.responseMinutes),
      onsiteMinutes: hoursToMinutes(this.getOptionalNumber(item, SLA_POLICY_FIELDS.onsiteMinutes)),
      workaroundMinutes: hoursToMinutes(this.getOptionalNumber(item, SLA_POLICY_FIELDS.workaroundMinutes)),
      resolutionMinutes: daysToMinutes(this.getOptionalNumber(item, SLA_POLICY_FIELDS.resolutionMinutes)),
      updateMinutes: this.getOptionalNumber(item, SLA_POLICY_FIELDS.updateMinutes),
      warningPercent: this.getRequiredNumber(item, SLA_POLICY_FIELDS.warningPercent),
      riskPercent: this.getRequiredNumber(item, SLA_POLICY_FIELDS.riskPercent),
      version: this.getRequiredNumber(item, SLA_POLICY_FIELDS.version),
      isActive: item[SLA_POLICY_FIELDS.isActive] === true,
    };
  }

  private getSeverity(
    value: string | number | boolean | ISeverityLookupValue | undefined,
  ): { id: number; code: TicketSeverity; level: string } {
    if (
      !value ||
      typeof value !== "object" ||
      typeof value.Id !== "number" ||
      typeof value.Level !== "string" ||
      TICKET_SEVERITIES.indexOf(value.Level as TicketSeverity) < 0
    ) {
      throw new Error("SLA policy has an invalid SeverityId lookup value.");
    }
    return {
      id: value.Id,
      code: value.Level as TicketSeverity,
      level: value.Level,
    };
  }

  private getCalendarType(value: unknown): SlaCalendarType {
    if (typeof value !== "string" || SLA_CALENDAR_TYPES.indexOf(value as SlaCalendarType) < 0) {
      throw new Error("SLA policy has an invalid CalendarType value.");
    }
    return value as SlaCalendarType;
  }

  private getRequiredString(item: ISlaPolicyListItem, field: string): string {
    const value = item[field];
    if (typeof value !== "string" || !value.trim()) {
      throw new Error(`SLA policy field '${field}' is required.`);
    }
    return value;
  }

  private getRequiredNumber(item: ISlaPolicyListItem, field: string): number {
    const value = item[field];
    if (typeof value !== "number") {
      throw new Error(`SLA policy field '${field}' is required.`);
    }
    return value;
  }

  private getOptionalNumber(item: ISlaPolicyListItem, field: string): number | undefined {
    const value = item[field];
    return typeof value === "number" ? value : undefined;
  }
}
