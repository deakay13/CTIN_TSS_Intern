import type { IReportWorkloadRow } from "../domain/models/ReportDetailModels";
import ReportStateReconstructor from "../domain/policies/ReportStateReconstructor";
import ReportWorkloadPolicy from "../domain/policies/ReportWorkloadPolicy";
import ReportWorkBudget from "../domain/policies/ReportWorkBudget";
import type { IReportRepository } from "../repositories/interfaces/IReportRepository";
import type { IReportDetailRepository } from "../repositories/interfaces/IReportDetailRepository";
import type { IReportWorkloadContext } from "./interfaces/IReportDetailReadService";

export class ReportWorkloadReadService {
  private readonly workloadPolicy = new ReportWorkloadPolicy();
  private readonly stateReconstructor = new ReportStateReconstructor();

  public constructor(
    private readonly dataRepository: Pick<IReportDetailRepository, "loadWorklogs">,
    private readonly sourceRepository: Pick<IReportRepository, "loadSourceData">,
  ) {}

  public async loadWorkload(request: IReportWorkloadContext): Promise<readonly IReportWorkloadRow[]> {
    const budget = new ReportWorkBudget(undefined, request.signal);
    const buildStartedAt = new Date().toISOString();
    let source;
    try {
      source = await this.sourceRepository.loadSourceData({
        fromInclusiveUtc: request.query.dateRange.fromInclusive,
        toExclusiveUtc: request.query.dateRange.toExclusive,
        buildStartedAtUtc: buildStartedAt,
        filter: request.resolvedFilter,
        dataScope: request.dataScope || { all: true, customerIds: [], projectIds: [], teamIds: [], participantTicketIds: [] },
        budget,
        signal: request.signal,
      });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") throw error;
      if (error instanceof Error && /REPORT_(TICKET_BUDGET_EXCEEDED|RELATED_BUDGET_EXCEEDED|TIMEOUT)/.test(error.message)) {
        throw new Error("REPORT_DETAIL_BUDGET_EXCEEDED");
      }
      throw new Error("REPORT_DETAIL_SOURCE_UNAVAILABLE");
    }
    const cutoffState = this.stateReconstructor.reconstructCutoffState({
      tickets: source.tickets,
      ticketSla: source.ticketSla,
      statusActivities: source.statusActivities,
      slaEvents: source.slaEvents,
      cutoff: request.query.dateRange.toExclusive,
      buildStartedAt,
    });
    const worklogs = await this.dataRepository.loadWorklogs({
      ticketIds: source.tickets.map((ticket) => ticket.id),
      fromInclusiveUtc: request.query.dateRange.fromInclusive,
      toExclusiveUtc: request.query.dateRange.toExclusive,
      budget,
      signal: request.signal,
    });

    const groupOptions = request.groupOptions ?? { teams: [], assignees: [] };
    const teamLabelById = new Map(groupOptions.teams.map((team) => [team.id, team.label]));
    const assigneeLabelByEmail = new Map(groupOptions.assignees.map((assignee) => [
      assignee.key.trim().toLowerCase(),
      assignee.label,
    ]));

    const calculatedRows = this.workloadPolicy.calculate({
      fromInclusiveUtc: request.query.dateRange.fromInclusive,
      toExclusiveUtc: request.query.dateRange.toExclusive,
      tickets: source.tickets.map((ticket) => {
        const statusAtCutoff = cutoffState.ticketStatusByTicketId.get(ticket.id);
        if (statusAtCutoff === undefined) throw new Error("REPORT_STATE_SCHEMA_INVALID");
        return {
          ticketId: ticket.id,
          statusAtCutoff,
          closedAt: ticket.closedAt,
          teamKey: ticket.assignedTeamId === undefined ? undefined : String(ticket.assignedTeamId),
          teamLabel: ticket.assignedTeamId === undefined
            ? undefined
            : teamLabelById.get(ticket.assignedTeamId) ?? String(ticket.assignedTeamId),
          assigneeEmail: ticket.primaryAssigneeEmail,
          assigneeLabel: ticket.primaryAssigneeEmail === undefined
            ? undefined
            : assigneeLabelByEmail.get(ticket.primaryAssigneeEmail.trim().toLowerCase()) ?? ticket.primaryAssigneeEmail.trim().toLowerCase(),
        };
      }),
      ticketSla: source.ticketSla.map((ticketSla) => {
        const slaStatus = cutoffState.slaStatusByTicketId.get(ticketSla.ticketId);
        if (slaStatus === undefined) throw new Error("REPORT_SLA_HISTORY_MISSING");
        return { ticketId: ticketSla.ticketId, slaStatus };
      }),
      worklogs,
    });

    return calculatedRows;
  }
}

export default ReportWorkloadReadService;
