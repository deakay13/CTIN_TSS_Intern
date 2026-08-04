import type { IReportDetailContext, IReportWorkloadRow } from "../domain/models/ReportDetailModels";
import ReportWorkloadPolicy from "../domain/policies/ReportWorkloadPolicy";
import ReportWorkBudget from "../domain/policies/ReportWorkBudget";
import type { IReportRepository } from "../repositories/interfaces/IReportRepository";
import type { IReportDetailRepository } from "../repositories/interfaces/IReportDetailRepository";

export class ReportWorkloadReadService {
  private readonly workloadPolicy = new ReportWorkloadPolicy();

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
    const worklogs = await this.dataRepository.loadWorklogs(source.tickets.map((ticket) => ticket.id), budget, request.signal);
    return this.workloadPolicy.calculate({
      tickets: source.tickets.map((ticket) => ({
        ticketId: ticket.id,
        status: ticket.currentStatus,
        teamKey: ticket.assignedTeamId === undefined ? undefined : String(ticket.assignedTeamId),
        teamLabel: ticket.assignedTeamId === undefined ? undefined : `Đội ${ticket.assignedTeamId}`,
        assigneeEmail: ticket.primaryAssigneeEmail,
        assigneeLabel: ticket.primaryAssigneeEmail,
      })),
      ticketSla: source.ticketSla.map((ticketSla) => ({
        ticketId: ticketSla.ticketId,
        slaStatus: ticketSla.currentStatus,
      })),
      worklogs,
    });
  }
}

export default ReportWorkloadReadService;
