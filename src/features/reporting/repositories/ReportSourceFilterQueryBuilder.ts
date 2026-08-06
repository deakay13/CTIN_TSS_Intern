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

  /** Tickets created inside the selected reporting period. */
  public ticketCreatedInPeriod(
    filter: IResolvedReportFilter,
    fromInclusiveUtc: string,
    toExclusiveUtc: string,
    dataScope: IReportDataScopeQuery,
  ): string {
    this.assertUtcInstant(fromInclusiveUtc);
    this.assertUtcInstant(toExclusiveUtc);
    if (Date.parse(fromInclusiveUtc) >= Date.parse(toExclusiveUtc)) {
      throw new Error("REPORT_SOURCE_FILTER_INVALID");
    }
    const odataFilter = this.ticketClauses(filter, dataScope, [
      `${REPORT_TICKET_FIELDS.created} ge '${fromInclusiveUtc}'`,
      `${REPORT_TICKET_FIELDS.created} lt '${toExclusiveUtc}'`,
    ]).join(" and ");

    // eslint-disable-next-line no-console
    console.log("[TSS_REP_TRACE_3_ODATA_QUERY]", JSON.stringify({
      context: "ticketCreatedInPeriod",
      filterCustomerIds: filter.customerIds,
      filterProjectIds: filter.projectIds,
      fromInclusiveUtc,
      toExclusiveUtc,
      generatedODataFilter: odataFilter,
    }, null, 2));

    return odataFilter;
  }

  /**
   * Current tickets that can contribute to an as-of snapshot.  Explicitly
   * enumerating statuses avoids SharePoint's non-index-friendly `ne` filter.
   */
  public ticketCurrentSnapshot(
    filter: IResolvedReportFilter,
    toExclusiveUtc: string,
    dataScope: IReportDataScopeQuery,
  ): string {
    this.assertUtcInstant(toExclusiveUtc);
    const activeStatuses = [
      "New", "Triage", "Assigned", "In Progress", "Waiting", "Resolved", "Pending Approval",
    ];
    const statuses = filter.statuses.length > 0
      ? filter.statuses.filter((status) => activeStatuses.indexOf(status) !== -1)
      : activeStatuses;
    if (statuses.length === 0) return "Id eq 0";
    return this.ticketClauses({ ...filter, statuses }, dataScope, [
      `${REPORT_TICKET_FIELDS.created} lt '${toExclusiveUtc}'`,
    ]).join(" and ");
  }

  /** Re-hydrates candidate IDs under the complete filter and RBAC data scope. */
  public ticketByIds(
    filter: IResolvedReportFilter,
    ticketIds: readonly number[],
    dataScope: IReportDataScopeQuery,
  ): string {
    const ids = this.numericGroup(REPORT_TICKET_FIELDS.id, ticketIds);
    if (!ids) throw new Error("REPORT_SOURCE_FILTER_INVALID");
    return this.ticketClauses(filter, dataScope, [ids]).join(" and ");
  }

  public ticketSla(
    filter: IResolvedReportFilter,
  ): string | undefined {
    return this.textGroup(
      REPORT_TICKET_SLA_FIELDS.slaStatus,
      filter.slaStatuses,
    );
  }

  public ticketSlaByTicketIds(
    filter: IResolvedReportFilter,
    ticketIds: readonly number[],
  ): string {
    const ids = this.numericGroup(`${REPORT_TICKET_SLA_FIELDS.ticketId}/Id`, ticketIds);
    if (!ids) throw new Error("REPORT_SOURCE_FILTER_INVALID");
    const sla = this.ticketSla(filter);
    return [ids, sla].filter((value): value is string => value !== undefined).join(" and ");
  }

  public statusActivitiesByTicketIds(
    ticketIds: readonly number[],
    fromInclusiveUtc: string,
    buildStartedAtUtc: string,
  ): string {
    this.assertUtcInstant(fromInclusiveUtc);
    this.assertUtcInstant(buildStartedAtUtc);
    const ids = this.numericGroup("TicketId/Id", ticketIds);
    if (!ids) throw new Error("REPORT_SOURCE_FILTER_INVALID");
    return [
      ids,
      `OccurredAt ge '${fromInclusiveUtc}'`,
      `OccurredAt le '${buildStartedAtUtc}'`,
      "ActivityType eq 'Status'",
    ].join(" and ");
  }

  public slaEventsByTicketIds(
    ticketIds: readonly number[],
    buildStartedAtUtc: string,
  ): string {
    this.assertUtcInstant(buildStartedAtUtc);
    const ids = this.numericGroup("TicketId/Id", ticketIds);
    if (!ids) throw new Error("REPORT_SOURCE_FILTER_INVALID");
    return [ids, `OccurredAt lt '${buildStartedAtUtc}'`].join(" and ");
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

  private ticketClauses(
    filter: IResolvedReportFilter,
    dataScope: IReportDataScopeQuery,
    extra: readonly string[],
  ): string[] {
    return [
      ...extra,
      this.numericGroup(REPORT_TICKET_FIELDS.customer, filter.customerIds),
      this.numericGroup(REPORT_TICKET_FIELDS.project, filter.projectIds),
      this.numericGroup(REPORT_TICKET_FIELDS.assignedTeam, filter.teamIds),
      this.numericGroup(`${REPORT_TICKET_FIELDS.primaryAssignee}Id`, filter.assigneeIds),
      this.textGroup(REPORT_TICKET_FIELDS.ticketType, filter.ticketTypes),
      this.numericGroup(REPORT_TICKET_FIELDS.severity, filter.severityIds),
      this.ticketStatusGroup(REPORT_TICKET_FIELDS.status, filter.statuses),
      this.dataScopeGroup(dataScope),
    ].filter((clause): clause is string => clause !== undefined);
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
