import type { IReportWorkloadRow } from "../domain/models/ReportDetailModels";
import type { IReportRowsResult } from "../domain/models/ReportDataQuality";
import ReportStateReconstructor from "../domain/policies/ReportStateReconstructor";
import ReportWorkloadPolicy from "../domain/policies/ReportWorkloadPolicy";
import ReportWorkBudget from "../domain/policies/ReportWorkBudget";
import type { IReportRepository } from "../repositories/interfaces/IReportRepository";
import type { IReportDetailRepository } from "../repositories/interfaces/IReportDetailRepository";
import type { IReportWorkloadContext } from "./interfaces/IReportDetailReadService";
import ReportSourceQualityPolicy from "../domain/policies/ReportSourceQualityPolicy";
import { logReportSourceQuality } from "./ReportSourceQualityLogger";
import type { ReportSourceDataBroker } from "./ReportSourceDataBroker";

export class ReportWorkloadReadService {
  private readonly workloadPolicy = new ReportWorkloadPolicy();
  private readonly stateReconstructor = new ReportStateReconstructor();
  private readonly sourceRepository: Pick<IReportRepository, "loadSourceData">;

  public constructor(
    private readonly dataRepository: Pick<IReportDetailRepository, "loadWorklogs">,
    sourceRepository: Pick<IReportRepository, "loadSourceData">,
    sourceBroker?: Pick<ReportSourceDataBroker, "loadSourceData">,
  ) {
    this.sourceRepository = sourceBroker || sourceRepository;
  }

  public async loadWorkload(request: IReportWorkloadContext): Promise<IReportRowsResult<IReportWorkloadRow>> {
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
      if (error instanceof Error && error.message === "REPORT_SOURCE_QUALITY_THRESHOLD_EXCEEDED") throw error;
      if (error instanceof Error && /REPORT_(TICKET_BUDGET_EXCEEDED|RELATED_BUDGET_EXCEEDED|TIMEOUT)/.test(error.message)) {
        throw new Error("REPORT_DETAIL_BUDGET_EXCEEDED");
      }
      throw new Error("REPORT_DETAIL_SOURCE_UNAVAILABLE");
    }
    const worklogResult = await this.dataRepository.loadWorklogs({
      ticketIds: source.tickets.map((ticket) => ticket.id),
      fromInclusiveUtc: request.query.dateRange.fromInclusive,
      toExclusiveUtc: request.query.dateRange.toExclusive,
      budget,
      signal: request.signal,
    });
    const quality = ReportSourceQualityPolicy.fromCandidateCount(source.dataQuality.candidateTicketCount);
    quality.merge(source.quarantineEvidence);
    quality.merge(worklogResult.quarantineEvidence);
    quality.assertWithinThreshold();
    const dataQuality = quality.snapshot();
    const evidence = quality.evidence();
    if (dataQuality.status === "partial") logReportSourceQuality(dataQuality, evidence, "partial");
    const excludedIds = new Set(evidence.ticketIds);
    const tickets = source.tickets.filter((ticket) => !excludedIds.has(ticket.id));
    const ticketSla = source.ticketSla.filter((row) => !excludedIds.has(row.ticketId));
    const statusActivities = source.statusActivities.filter((row) => !excludedIds.has(row.ticketId));
    const slaEvents = source.slaEvents.filter((row) => !excludedIds.has(row.ticketId));
    const worklogs = worklogResult.value.filter((row) => !excludedIds.has(row.ticketId));
    const cutoffState = this.stateReconstructor.reconstructCutoffState({
      tickets,
      ticketSla,
      statusActivities,
      slaEvents,
      cutoff: request.query.dateRange.toExclusive,
      buildStartedAt,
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
      tickets: tickets.map((ticket) => {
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
      ticketSla: ticketSla.map((ticketSla) => {
        const slaStatus = cutoffState.slaStatusByTicketId.get(ticketSla.ticketId);
        if (slaStatus === undefined) throw new Error("REPORT_SLA_HISTORY_MISSING");
        return { ticketId: ticketSla.ticketId, slaStatus };
      }),
      worklogs,
    });

    return { rows: calculatedRows, dataQuality };
  }
}

export default ReportWorkloadReadService;
