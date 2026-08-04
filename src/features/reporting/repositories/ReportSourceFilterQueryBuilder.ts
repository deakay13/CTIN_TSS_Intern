import type { IResolvedReportFilter } from "../domain/models/ReportFilterOptions";
import {
  REPORT_TICKET_FIELDS,
  REPORT_TICKET_SLA_FIELDS,
} from "../config/reportSharePointSchema";
import { mapDomainTicketStatusToSharePoint } from "./ReportTicketStatusChoiceMapper";
import type {
  IReportDataScopeClause,
  IReportDataScopeQuery,
} from "../domain/policies/ReportDataScopeQueryPolicy";

export class ReportSourceFilterQueryBuilder {
  public ticket(
    filter: IResolvedReportFilter,
    toExclusiveUtc: string,
    dataScope: IReportDataScopeQuery,
  ): string {
    this.assertUtcInstant(toExclusiveUtc);
    const clauses = [
      `${REPORT_TICKET_FIELDS.created} lt '${toExclusiveUtc}'`,
      this.numericGroup(REPORT_TICKET_FIELDS.customer, filter.customerIds),
      this.numericGroup(REPORT_TICKET_FIELDS.project, filter.projectIds),
      this.numericGroup(REPORT_TICKET_FIELDS.assignedTeam, filter.teamIds),
      this.numericGroup(
        `${REPORT_TICKET_FIELDS.primaryAssignee}Id`,
        filter.assigneeIds,
      ),
      this.textGroup(REPORT_TICKET_FIELDS.ticketType, filter.ticketTypes),
      this.numericGroup(REPORT_TICKET_FIELDS.severity, filter.severityIds),
      this.ticketStatusGroup(REPORT_TICKET_FIELDS.status, filter.statuses),
      this.dataScopeGroup(dataScope),
    ].filter((clause): clause is string => clause !== undefined);

    return clauses.join(" and ");
  }

  public ticketSla(
    filter: IResolvedReportFilter,
  ): string | undefined {
    return this.textGroup(
      REPORT_TICKET_SLA_FIELDS.slaStatus,
      filter.slaStatuses,
    );
  }

  private numericGroup(
    field: string,
    values: readonly number[],
  ): string | undefined {
    const normalized = Array.from(new Set(values));
    normalized.forEach((value) => {
      if (!Number.isFinite(value) || !Number.isInteger(value) || value <= 0) {
        throw new Error("REPORT_SOURCE_FILTER_INVALID");
      }
    });
    normalized.sort((left, right) => left - right);
    return this.group(normalized.map((value) => `${field} eq ${value}`));
  }

  private textGroup(
    field: string,
    values: readonly string[],
  ): string | undefined {
    const normalized = Array.from(new Set(values));
    normalized.forEach((value) => {
      if (typeof value !== "string" || value.trim().length === 0) {
        throw new Error("REPORT_SOURCE_FILTER_INVALID");
      }
    });
    normalized.sort();
    return this.group(normalized.map(
      (value) => `${field} eq '${this.escapeText(value)}'`,
    ));
  }

  private ticketStatusGroup(
    field: string,
    values: readonly string[],
  ): string | undefined {
    const normalized = values.map((value) => {
      const raw = mapDomainTicketStatusToSharePoint(value);
      if (!raw) throw new Error("REPORT_SOURCE_FILTER_INVALID");
      return raw;
    });
    return this.textGroup(field, normalized);
  }

  private group(clauses: readonly string[]): string | undefined {
    if (clauses.length === 0) return undefined;
    return clauses.length === 1
      ? clauses[0]
      : `(${clauses.join(" or ")})`;
  }

  private dataScopeGroup(dataScope: IReportDataScopeQuery): string | undefined {
    if (!dataScope || typeof dataScope !== "object") {
      throw new Error("REPORT_SOURCE_FILTER_INVALID");
    }
    if (dataScope.all) {
      if (dataScope.constraints && dataScope.constraints.length > 0) {
        throw new Error("REPORT_SOURCE_FILTER_INVALID");
      }
      return undefined;
    }
    const constraints = dataScope.constraints && dataScope.constraints.length > 0
      ? dataScope.constraints
      : [dataScope];
    const groups = constraints.map((constraint) => this.dataScopeClauseGroup(constraint));
    return groups.length === 1 ? groups[0] : `(${groups.join(" and ")})`;
  }

  private dataScopeClauseGroup(dataScope: IReportDataScopeClause): string {
    if (
      !dataScope ||
      typeof dataScope !== "object" ||
      !Array.isArray(dataScope.customerIds) ||
      !Array.isArray(dataScope.projectIds) ||
      !Array.isArray(dataScope.teamIds) ||
      !Array.isArray(dataScope.participantTicketIds)
    ) {
      throw new Error("REPORT_SOURCE_FILTER_INVALID");
    }
    if (dataScope.all) throw new Error("REPORT_SOURCE_FILTER_INVALID");
    const scopeClauses = [
      this.numericGroup(REPORT_TICKET_FIELDS.customer, dataScope.customerIds),
      this.numericGroup(REPORT_TICKET_FIELDS.project, dataScope.projectIds),
      this.numericGroup(REPORT_TICKET_FIELDS.assignedTeam, dataScope.teamIds),
      this.numericGroup(REPORT_TICKET_FIELDS.id, dataScope.participantTicketIds),
      dataScope.createdByEmail
        ? `${REPORT_TICKET_FIELDS.author}/EMail eq '${this.escapeText(dataScope.createdByEmail)}'`
        : undefined,
      dataScope.assignedEmail
        ? `${REPORT_TICKET_FIELDS.primaryAssignee}/EMail eq '${this.escapeText(dataScope.assignedEmail)}'`
        : undefined,
    ].filter((clause): clause is string => clause !== undefined);
    if (scopeClauses.length === 0) throw new Error("REPORT_SOURCE_FILTER_INVALID");
    const group = this.group(scopeClauses);
    if (!group) throw new Error("REPORT_SOURCE_FILTER_INVALID");
    return group;
  }

  private escapeText(value: string): string {
    return value.replace(/'/g, "''");
  }

  private assertUtcInstant(value: string): void {
    const time = Date.parse(value);
    if (
      !Number.isFinite(time) ||
      new Date(time).toISOString() !== value
    ) {
      throw new Error("REPORT_SOURCE_FILTER_INVALID");
    }
  }
}

export default ReportSourceFilterQueryBuilder;
