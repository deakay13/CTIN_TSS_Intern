import type { IReportDetailContext, IReportWorkloadRow } from "../domain/models/ReportDetailModels";
import ReportStateReconstructor from "../domain/policies/ReportStateReconstructor";
import ReportWorkloadPolicy from "../domain/policies/ReportWorkloadPolicy";
import ReportWorkBudget from "../domain/policies/ReportWorkBudget";
import type { IReportRepository } from "../repositories/interfaces/IReportRepository";
import type { IReportDetailRepository } from "../repositories/interfaces/IReportDetailRepository";

export class ReportWorkloadReadService {
  private readonly workloadPolicy = new ReportWorkloadPolicy();
  private readonly stateReconstructor = new ReportStateReconstructor();

  public constructor(
    private readonly dataRepository: Pick<IReportDetailRepository, "loadWorklogs">,
    private readonly sourceRepository: Pick<IReportRepository, "loadSourceData">,
  ) {}

  public async loadWorkload(request: IReportDetailContext): Promise<readonly IReportWorkloadRow[]> {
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
    const worklogs = await this.dataRepository.loadWorklogs(source.tickets.map((ticket) => ticket.id), budget, request.signal);

    console.log(
      "[REP_WORKLOAD_RAW_DATA]",
      JSON.stringify(
        {
          query: request.query,
          resolvedFilter: request.resolvedFilter,
          ticketsCount: source.tickets.length,
          tickets: source.tickets,
          ticketSlaCount: source.ticketSla.length,
          ticketSla: source.ticketSla,
          worklogsCount: worklogs.length,
          worklogs,
        },
        null,
        2
      )
    );

    const calculatedRows = this.workloadPolicy.calculate({
      tickets: source.tickets.map((ticket) => {
        const statusAtCutoff = cutoffState.ticketStatusByTicketId.get(ticket.id);
        if (statusAtCutoff === undefined) throw new Error("REPORT_STATE_SCHEMA_INVALID");
        return {
          ticketId: ticket.id,
          status: ticket.currentStatus,
          statusAtCutoff,
          teamKey: ticket.assignedTeamId === undefined ? undefined : String(ticket.assignedTeamId),
          teamLabel: ticket.assignedTeamId === undefined ? undefined : `Đội ${ticket.assignedTeamId}`,
          assigneeEmail: ticket.primaryAssigneeEmail,
          assigneeLabel: ticket.primaryAssigneeEmail,
        };
      }),
      ticketSla: source.ticketSla.map((ticketSla) => {
        const slaStatus = cutoffState.slaStatusByTicketId.get(ticketSla.ticketId);
        if (slaStatus === undefined) throw new Error("REPORT_SLA_HISTORY_MISSING");
        return { ticketId: ticketSla.ticketId, slaStatus };
      }),
      worklogs,
    });

    console.log(
      "[REP_WORKLOAD_CALCULATED_ROWS]",
      JSON.stringify(
        {
          rowCount: calculatedRows.length,
          rows: calculatedRows,
        },
        null,
        2
      )
    );

    return calculatedRows;
  }
}

export default ReportWorkloadReadService;
