import {
  REPORT_DETAIL_PAGE_SIZE,
} from "../config/reportDetailSharePointSchema";
import { ENV_TSS_SLA_NOTIFICATION_OUTBOX_CUTOVER_AT } from "@config/EnvConfig";
import type {
  IReportDetailContext,
  IReportCustomerProjectMetrics,
  IReportCountedPage,
  IReportDrilldownRow,
  IReportPage,
  IReportPageRequest,
  IReportSlaRiskRow,
  IReportSlaTimelineMetrics,
  ReportDrilldownPopulation,
} from "../domain/models/ReportDetailModels";
import type { IReportQuery } from "../domain/models/ReportQuery";
import type { IResolvedReportFilter } from "../domain/models/ReportFilterOptions";
import type { IReportDataScopeQuery } from "../domain/policies/ReportDataScopeQueryPolicy";
import ReportMetricPopulationPolicy from "../domain/policies/ReportMetricPopulationPolicy";
import ReportStateReconstructor from "../domain/policies/ReportStateReconstructor";
import ReportDetailContinuationPolicy from "../domain/policies/ReportDetailContinuationPolicy";
import ReportWorkBudget from "../domain/policies/ReportWorkBudget";
import ReportCustomerSlaPolicy from "../domain/policies/ReportCustomerSlaPolicy";
import ReportSlaRiskPriorityPolicy from "../domain/policies/ReportSlaRiskPriorityPolicy";
import ReportQueryService from "./ReportQueryService";
import type { IReportRepository, IReportSourceData } from "../repositories/interfaces/IReportRepository";
import type { IReportDetailRepository, IReportSlaRiskDetailRepository } from "../repositories/interfaces/IReportDetailRepository";
import type { IReportDetailReadService } from "./interfaces/IReportDetailReadService";
import type {
  IReportDataQuality,
  IReportQuarantineEvidence,
  IReportRowsResult,
} from "../domain/models/ReportDataQuality";
import ReportSourceQualityPolicy from "../domain/policies/ReportSourceQualityPolicy";
import { logReportSourceQuality } from "./ReportSourceQualityLogger";
import type { IReportDetailRepositoryResult } from "../repositories/interfaces/IReportDetailRepository";
import type { ReportSourceDataBroker } from "./ReportSourceDataBroker";
import ReportHistoricalFilterPolicy from "../domain/policies/ReportHistoricalFilterPolicy";
import type { IReportRootCauseRepository } from "../repositories/interfaces/IReportRootCauseRepository";
import type { IReportRootCauseResponse } from "../domain/models/ReportRootCause";

type ISourceRepository = Pick<IReportRepository, "loadSourceData">;

const nowMs = (): number =>
  typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : Date.now();

export class ReportDetailReadService implements Pick<IReportDetailReadService, "loadDrilldown" | "loadSlaRisk" | "loadCustomerProject" | "loadSlaTimeline"> {
  private readonly queryService = new ReportQueryService();
  private readonly reconstructor = new ReportStateReconstructor();
  private readonly populationPolicy = new ReportMetricPopulationPolicy();
  private readonly continuationPolicy = new ReportDetailContinuationPolicy();
  private readonly customerSlaPolicy = new ReportCustomerSlaPolicy();
  private readonly slaRiskPriorityPolicy = new ReportSlaRiskPriorityPolicy();
  private readonly historicalFilterPolicy = new ReportHistoricalFilterPolicy();
  private readonly sourceRepository: ISourceRepository;

  public constructor(
    private readonly dataRepository: IReportDetailRepository & IReportSlaRiskDetailRepository,
    sourceRepository: ISourceRepository,
    sourceBroker?: Pick<ReportSourceDataBroker, "loadSourceData">,
    private readonly rootCauseRepository?: IReportRootCauseRepository,
  ) {
    this.sourceRepository = sourceBroker || sourceRepository;
  }

  public async loadDrilldown(request: IReportDetailContext & {
    readonly population: ReportDrilldownPopulation;
    readonly page: IReportPageRequest;
  }): Promise<IReportCountedPage<IReportDrilldownRow>> {
    const startedAt = nowMs();
    const normalizedQuery = this.queryService.normalize(request.query);
    const page = this.validatePage(request.page);
    const population = this.normalizePopulation(request.population);
    const key = this.continuationPolicy.requestKey(normalizedQuery, request.resolvedFilter);
    const offset = this.continuationPolicy.resolve(page.nextLink, key, population);

    // eslint-disable-next-line no-console
    console.info("[TSS_REP_DRILLDOWN_STEP_1_START]", JSON.stringify({
      timestamp: new Date().toISOString(),
      population,
      pageSize: page.pageSize,
      offset,
      dateRange: normalizedQuery.dateRange,
      filter: normalizedQuery.filter,
    }, null, 2));

    const budget = new ReportWorkBudget(undefined, request.signal);
    const buildStartedAt = new Date().toISOString();
    const sourceStartedAt = nowMs();
    const source = await this.loadSource(
      normalizedQuery,
      request.resolvedFilter,
      budget,
      buildStartedAt,
      request.signal,
      request.dataScope,
      "rep.drilldown",
    );
    const sourceDurationMs = Math.round(nowMs() - sourceStartedAt);

    // eslint-disable-next-line no-console
    console.info("[TSS_REP_DRILLDOWN_STEP_2_SOURCE_LOADED]", JSON.stringify({
      timestamp: new Date().toISOString(),
      sourceDurationMs,
      sourceCounts: {
        tickets: source.tickets.length,
        ticketSla: source.ticketSla.length,
        slaEvents: source.slaEvents.length,
        statusActivities: source.statusActivities.length,
      },
      dataQuality: source.dataQuality,
      quarantinedTicketsCount: source.quarantineEvidence.ticketIds.length,
    }, null, 2));

    const cutoff = this.reconstruct(normalizedQuery, source, buildStartedAt);
    const ids = this.selectPopulationIds(
      normalizedQuery,
      population,
      source,
      cutoff,
      buildStartedAt,
    );
    const requestedIds = ids.slice(offset, offset + page.pageSize);

    // eslint-disable-next-line no-console
    console.info("[TSS_REP_DRILLDOWN_STEP_3_POPULATION_SELECTED]", JSON.stringify({
      timestamp: new Date().toISOString(),
      populationKind: population.kind,
      totalPopulationIdsCount: ids.length,
      requestedHydrationIdsCount: requestedIds.length,
      isFullPopulationHydration: false,
      reason: `Hydrating only current page slice (${requestedIds.length} tickets).`,
    }, null, 2));

    const hydrateStartedAt = nowMs();
    const hydration = await this.hydrateDrilldownRows(
      requestedIds,
      cutoff,
      budget,
      request.signal,
    );
    const hydrateDurationMs = Math.round(nowMs() - hydrateStartedAt);

    // eslint-disable-next-line no-console
    console.info("[TSS_REP_DRILLDOWN_STEP_4_HYDRATION_DONE]", JSON.stringify({
      timestamp: new Date().toISOString(),
      hydrateDurationMs,
      hydratedRowsCount: hydration.value.length,
      quarantinedEvidenceCount: hydration.quarantineEvidence.ticketIds.length,
    }, null, 2));

    const quality = this.finalizeQuality(source, [hydration.quarantineEvidence]);
    const validRows = hydration.value
      .filter((row) => !quality.excludedTicketIds.has(row.ticketId));
    const result = validRows;
    const total = ids.filter((id) => !quality.excludedTicketIds.has(id)).length;
    const nextOffset = offset + result.length;
    const nextLink = nextOffset < total
      ? this.continuationPolicy.create(key, population, nextOffset)
      : undefined;

    // eslint-disable-next-line no-console
    console.info("[TSS_REP_DRILLDOWN_STEP_5_MATCHING_AND_PAGING]", JSON.stringify({
      timestamp: new Date().toISOString(),
      validHydratedRowsCount: validRows.length,
      exactMatchedCustomerProjectRowsCount: population.kind === "CustomerProject" ? total : undefined,
      returnedRowsForCurrentPage: result.length,
      totalItems: total,
      offset,
      nextOffset,
      hasNextLink: nextLink !== undefined,
      totalDrilldownDurationMs: Math.round(nowMs() - startedAt),
    }, null, 2));

    this.logDrilldownTrace({
      populationKind: population.kind,
      pageSize: page.pageSize,
      requestedIdCount: requestedIds.length,
      returnedRowCount: result.length,
      totalItems: total,
      hasNextLink: nextLink !== undefined,
      dataQualityStatus: quality.dataQuality.status,
      candidateTicketCount: quality.dataQuality.candidateTicketCount,
      excludedTicketCount: quality.dataQuality.excludedTicketCount,
      sourceCounts: {
        tickets: source.tickets.length,
        ticketSla: source.ticketSla.length,
        slaEvents: source.slaEvents.length,
        statusActivities: source.statusActivities.length,
      },
      durationMs: {
        sourceLoad: sourceDurationMs,
        hydrate: hydrateDurationMs,
        total: Math.round(nowMs() - startedAt),
      },
    });
    return {
      rows: result,
      totalItems: total,
      nextLink,
      dataQuality: quality.dataQuality,
    };
  }

  public async loadSlaRisk(request: IReportDetailContext & {
    readonly asOfUtc: string;
    readonly page: IReportPageRequest;
  }): Promise<IReportPage<IReportSlaRiskRow>> {
    const normalizedQuery = this.queryService.normalize(request.query);
    const asOfUtc = this.assertUtcInstant(request.asOfUtc);
    const page = this.validatePage(request.page);
    const key = this.continuationPolicy.requestKey(normalizedQuery, request.resolvedFilter);
    const offset = this.continuationPolicy.resolve(page.nextLink, key, "SlaRisk");
    const budget = new ReportWorkBudget(undefined, request.signal);
    const buildStartedAt = new Date().toISOString();
    const source = await this.loadSource(
      normalizedQuery,
      request.resolvedFilter,
      budget,
      buildStartedAt,
      request.signal,
      request.dataScope,
    );
    const cutoff = this.reconstruct(normalizedQuery, source, buildStartedAt);
    const riskIds = this.selectPeriodTickets(normalizedQuery, source)
      .map((ticket) => ticket.id)
      .filter((id) => {
        const status = cutoff.slaStatusByTicketId.get(id);
        return status === "At Risk" || status === "Breached";
      })
      .sort((left, right) => left - right);
    const quality = this.finalizeQuality(source, []);
    const validRiskIds = riskIds.filter((id) => !quality.excludedTicketIds.has(id));
    const ticketsById = new Map(source.tickets.map((row) => [row.id, row]));
    const slaByTicketId = new Map(source.ticketSla.map((row) => [row.ticketId, row]));
    const results = validRiskIds.map((id) => {
      const ticket = ticketsById.get(id);
      const sla = slaByTicketId.get(id);
      const slaStatus = cutoff.slaStatusByTicketId.get(id);
      if (!ticket || !sla || (slaStatus !== "At Risk" && slaStatus !== "Breached")) throw new Error("REPORT_DETAIL_SOURCE_INVALID");
      return {
        ticketId: ticket.id,
        ticketCode: ticket.ticketCode,
        severityCode: ticket.severityCode,
        severityLevel: ticket.severityLevel ?? Number.MAX_SAFE_INTEGER,
        customerCode: ticket.customerCode ?? "",
        projectCode: ticket.projectCode ?? "",
        assigneeEmail: ticket.primaryAssigneeEmail,
        ticketType: ticket.ticketType,
        status: cutoff.ticketStatusByTicketId.get(id),
        slaStatus,
        resolutionDueAt: sla.resolutionDueAt,
        remainingMinutes: this.slaRiskPriorityPolicy.remainingMinutes(sla.resolutionDueAt, asOfUtc),
      };
    });
    results.sort((left, right) => this.slaRiskPriorityPolicy.compare(left, right));
    const rows = results.slice(offset, offset + page.pageSize)
      .map(({ severityLevel: _severityLevel, ...row }) => row);
    const nextOffset = offset + rows.length;
    return {
      rows,
      nextLink: nextOffset < results.length
        ? this.continuationPolicy.create(key, "SlaRisk", nextOffset)
        : undefined,
      dataQuality: quality.dataQuality,
    };
  }

  public async loadCustomerProject(request: IReportDetailContext): Promise<IReportRowsResult<IReportCustomerProjectMetrics>> {
    const normalizedQuery = this.queryService.normalize(request.query);
    const budget = new ReportWorkBudget(undefined, request.signal);
    const buildStartedAt = new Date().toISOString();
    const source = await this.loadSource(
      normalizedQuery,
      request.resolvedFilter,
      budget,
      buildStartedAt,
      request.signal,
      request.dataScope,
    );
    const cutoff = this.reconstruct(normalizedQuery, source, buildStartedAt);
    const scopedTickets = this.selectPeriodTickets(normalizedQuery, source);
    const ticketIds = scopedTickets.map((ticket) => ticket.id).sort((left, right) => left - right);
    if (ticketIds.length === 0) {
      const quality = this.finalizeQuality(source, []);
      return { rows: [], dataQuality: quality.dataQuality };
    }
    const [ticketResult, slaResult, rootCauseResponses] = await Promise.all([
      this.dataRepository.loadTicketRows(ticketIds, budget, request.signal),
      this.dataRepository.loadSlaRows(ticketIds, budget, request.signal),
      this.loadRootCauseResponses(ticketIds, budget, request.signal),
    ]);
    const quality = this.finalizeQuality(source, [
      ticketResult.quarantineEvidence,
      slaResult.quarantineEvidence,
    ]);
    const ticketRows = ticketResult.value;
    const slaRows = slaResult.value.filter((row) => !quality.excludedTicketIds.has(row.ticketId));
    const includedTickets = scopedTickets.filter((ticket) => !quality.excludedTicketIds.has(ticket.id));
    const ticketRowsById = this.indexUnique(ticketRows, (row) => row.ticketId);
    const slaRowsByTicketId = this.indexUnique(slaRows, (row) => row.ticketId);
    const includedTicketIds = includedTickets.map((ticket) => ticket.id);
    const includedTicketsById = this.indexUnique(includedTickets, (ticket) => ticket.id);
    this.assertExactKeys(ticketRowsById, includedTicketIds);
    this.assertSubsetKeys(slaRowsByTicketId, includedTicketIds);

    return {
      rows: this.customerSlaPolicy.customerProject({
        tickets: includedTickets.map((ticket) => {
        const row = ticketRowsById.get(ticket.id);
        if (!row) throw new Error("REPORT_DETAIL_SOURCE_INVALID");
        return {
          ticketId: ticket.id,
          customerCode: row.customerCode,
          customerName: row.customerName,
          projectCode: row.projectCode,
          projectName: row.projectName,
          isOutOfScope: ticket.scopeResolutionState === "OutOfScope",
          ticketType: ticket.ticketType,
          severityKey: ticket.severityCode,
        };
        }),
        ticketSla: slaRows.map((row) => {
          const ticket = includedTicketsById.get(row.ticketId)!;
          const cutoff = Date.parse(normalizedQuery.dateRange.toExclusive);
          const completedBeforeCutoff = (at: string | undefined): boolean =>
            at !== undefined && Date.parse(at) < cutoff;
          return {
            ticketId: row.ticketId,
            status: this.reconstructor.reconstructSlaStatus(row.ticketId, source.slaEvents, normalizedQuery.dateRange.toExclusive),
            responseTimeMinutes: completedBeforeCutoff(ticket.firstResponseAt) ? row.responseMinutesActual : undefined,
            resolutionTimeMinutes: completedBeforeCutoff(ticket.resolvedAt ?? ticket.closedAt) ? row.resolutionMinutesActual : undefined,
          };
        }),
        rootCauseResponses,
      }),
      dataQuality: quality.dataQuality,
    };
  }

  private async loadRootCauseResponses(
    ticketIds: readonly number[],
    budget: ReportWorkBudget,
    signal?: AbortSignal,
  ): Promise<readonly IReportRootCauseResponse[]> {
    if (!this.rootCauseRepository) return [];
    try {
      return await this.rootCauseRepository.loadByTicketIds(ticketIds, budget, signal);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") throw error;
      // Root-cause answers enrich the report but must not hide valid
      // customer/project totals when historical form data is malformed.
      // eslint-disable-next-line no-console
      console.warn("[TSS_REPORT_ROOT_CAUSE_ENRICHMENT_UNAVAILABLE]");
      return [];
    }
  }

  public async loadSlaTimeline(request: IReportDetailContext): Promise<IReportRowsResult<IReportSlaTimelineMetrics>> {
    const normalizedQuery = this.queryService.normalize(request.query);
    const budget = new ReportWorkBudget(undefined, request.signal);
    const source = await this.loadSource(
      normalizedQuery,
      request.resolvedFilter,
      budget,
      new Date().toISOString(),
      request.signal,
      request.dataScope,
    );
    const ticketIds = this.selectPeriodTickets(normalizedQuery, source)
      .map((ticket) => ticket.id)
      .sort((left, right) => left - right);
    if (ticketIds.length === 0) {
      const quality = this.finalizeQuality(source, []);
      return { rows: [], dataQuality: quality.dataQuality };
    }
    const timelineResult = await this.dataRepository.loadSlaTimelineSource({
      ticketIds,
      fromInclusiveUtc: normalizedQuery.dateRange.fromInclusive,
      toExclusiveUtc: normalizedQuery.dateRange.toExclusive,
      budget,
      signal: request.signal,
    });


    const quality = this.finalizeQuality(source, [timelineResult.quarantineEvidence]);
    const timeline = timelineResult.value;
    const includedTickets = source.tickets.filter((ticket) => !quality.excludedTicketIds.has(ticket.id));
    const ticketsById = this.indexUnique(includedTickets, (ticket) => ticket.id);
    const ticketSlaById = this.indexUnique(timeline.ticketSla, (row) => row.ticketSlaId);
    const ticketSlaByTicketId = this.indexUnique(timeline.ticketSla, (row) => row.ticketId);
    const definitionsById = this.indexUnique(timeline.slaDefinitions, (row) => row.slaDefinitionId);
    this.assertSubsetKeys(ticketSlaByTicketId, ticketIds);

    const resolveDimensions = (ticketId: number, ticketSlaId?: number) => {
      const ticket = ticketsById.get(ticketId);
      const ticketSla = ticketSlaId === undefined
        ? ticketSlaByTicketId.get(ticketId)
        : ticketSlaById.get(ticketSlaId);
      if (!ticket || !ticketSla || ticketSla.ticketId !== ticketId) {
        throw new Error("REPORT_DETAIL_SOURCE_INVALID");
      }
      const definition = definitionsById.get(ticketSla.slaDefinitionId);
      if (!definition) {
        throw new Error(
          `REPORT_SLA_TIMELINE_SLA_DEFINITION_NOT_FOUND: ticketId=${ticketId}; ` +
            `ticketSlaId=${ticketSla.ticketSlaId}; ` +
            `slaDefinitionId=${ticketSla.slaDefinitionId}`,
        );
      }
      const revisionLabel = ticketSla.policyRevisionLabel ||
        definition.currentRevisionLabel;
      return {
        severityKey: definition.severityKey,
        slaDefinitionKey: `${definition.slaCode}@${revisionLabel}`,
      };
    };

    const ticketSla = timeline.ticketSla.flatMap((snapshot) => {
      const ticket = ticketsById.get(snapshot.ticketId);
      const dimensions = resolveDimensions(snapshot.ticketId, snapshot.ticketSlaId);
      if (!ticket) throw new Error("REPORT_DETAIL_SOURCE_INVALID");
      const terminalAt = ticket.currentStatus === "Resolved"
        ? ticket.resolvedAt
        : ticket.currentStatus === "Closed" || ticket.currentStatus === "Cancelled" || ticket.currentStatus === "Soft Deleted"
          ? ticket.closedAt
          : undefined;
      // A terminal state without its transition timestamp cannot safely enter a
      // historical denominator. Fail closed until the Ticket source exposes it.
      if ((ticket.currentStatus === "Cancelled" || ticket.currentStatus === "Soft Deleted") && !terminalAt) return [];
      return [{ ticketSlaId: snapshot.ticketSlaId, ticketId: snapshot.ticketId, startedAt: snapshot.startedAt, terminalAt, ...dimensions }];
    });



    const result = this.customerSlaPolicy.timeline({
      fromInclusiveUtc: normalizedQuery.dateRange.fromInclusive,
      toExclusiveUtc: normalizedQuery.dateRange.toExclusive,
      cutoverAtUtc: this.slaNotificationCutoverAt(),
      ticketSla,
      events: timeline.events.map((event) => ({ id: event.id, ticketSlaId: event.ticketSlaId, occurredAt: event.occurredAt, eventType: event.eventType })),
      escalations: timeline.escalations.map((event) => ({ id: event.id, ticketSlaId: event.ticketSlaId, occurredAt: event.occurredAt })),
    });


    return { rows: result, dataQuality: quality.dataQuality };

  }

  private slaNotificationCutoverAt(): string | undefined {
    const raw = typeof ENV_TSS_SLA_NOTIFICATION_OUTBOX_CUTOVER_AT === "string"
      ? ENV_TSS_SLA_NOTIFICATION_OUTBOX_CUTOVER_AT.trim()
      : "";
    if (!raw || raw === "disabled") return undefined;
    const parsed = Date.parse(raw);
    if (!Number.isFinite(parsed) || new Date(parsed).toISOString() !== raw) throw new Error("REPORT_SLA_TIMELINE_CUTOVER_INVALID");
    const local = new Date(parsed + 7 * 60 * 60 * 1000);
    if (local.getUTCHours() !== 0 || local.getUTCMinutes() !== 0 || local.getUTCSeconds() !== 0 || local.getUTCMilliseconds() !== 0) {
      throw new Error("REPORT_SLA_TIMELINE_CUTOVER_INVALID");
    }
    return raw;
  }

  private async loadSource(
    query: IReportQuery,
    filter: IResolvedReportFilter,
    budget: ReportWorkBudget,
    buildStartedAt: string,
    signal?: AbortSignal,
    dataScope: IReportDataScopeQuery = { all: true, customerIds: [], projectIds: [], teamIds: [], participantTicketIds: [] },
    diagnosticTag?: "rep.drilldown",
  ): Promise<IReportSourceData> {
    try {
      const source = await this.sourceRepository.loadSourceData({
        fromInclusiveUtc: query.dateRange.fromInclusive,
        toExclusiveUtc: query.dateRange.toExclusive,
        buildStartedAtUtc: buildStartedAt,
        filter,
        dataScope,
        budget,
        signal,
        diagnosticTag,
      });
      const cutoff = this.reconstruct(query, source, buildStartedAt);
      return this.historicalFilterPolicy.apply(source, cutoff, filter);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") throw error;
      if (error instanceof Error && error.message === "REPORT_SOURCE_QUALITY_THRESHOLD_EXCEEDED") throw error;
      // eslint-disable-next-line no-console
      console.error("[TSS_REPORT_DETAIL_READ_ERROR]", error);
      if (error instanceof Error && /REPORT_(TICKET_BUDGET_EXCEEDED|RELATED_BUDGET_EXCEEDED|TIMEOUT)/.test(error.message)) {
        throw new Error("REPORT_DETAIL_BUDGET_EXCEEDED");
      }
      throw new Error("REPORT_DETAIL_SOURCE_UNAVAILABLE");
    }

  }

  private reconstruct(query: IReportQuery, source: IReportSourceData, buildStartedAt: string) {
    return this.reconstructor.reconstructCutoffState({
      ...source,
      cutoff: query.dateRange.toExclusive,
      buildStartedAt,
    });
  }

  private selectPopulationIds(
    query: IReportQuery,
    population: ReportDrilldownPopulation,
    source: IReportSourceData,
    cutoff: ReturnType<ReportStateReconstructor["reconstructCutoffState"]>,
    buildStartedAt: string,
  ): readonly number[] {
    const input = {
      tickets: source.tickets,
      statusActivities: source.statusActivities,
      slaEvents: source.slaEvents,
      cutoffState: cutoff,
      fromInclusive: "",
      toExclusive: "",
      buildStartedAt,
    };
    if (population.kind === "Metric") {
      return this.populationPolicy.selectTicketIds(population.metric, {
        ...input,
        fromInclusive: query.dateRange.fromInclusive,
        toExclusive: query.dateRange.toExclusive,
      });
    }
    if (population.kind === "WorkloadEngineer") {
      return this.selectPeriodTickets(query, source)
        .filter((ticket) => ticket.primaryAssigneeEmail?.trim().toLowerCase() === population.assigneeEmail)
        .map((ticket) => ticket.id)
        .sort((left, right) => left - right);
    }
    if (population.kind === "CustomerProject") {
      return this.selectPeriodTickets(query, source)
        .filter((ticket) =>
          (population.isOutOfScope === true
            ? ticket.scopeResolutionState === "OutOfScope" && ticket.customerCode === population.customerCode
            : ticket.scopeResolutionState !== "OutOfScope" && (population.customerCode === undefined || ticket.customerCode === population.customerCode)) &&
          (population.projectCode === undefined || ticket.projectCode === population.projectCode))
        .map((ticket) => ticket.id)
        .sort((left, right) => left - right);
    }
    return source.tickets.map((ticket) => ticket.id).sort((left, right) => left - right);
  }

  private selectPeriodTickets(
    query: IReportQuery,
    source: IReportSourceData,
  ): readonly IReportSourceData["tickets"][number][] {
    const fromInclusive = Date.parse(query.dateRange.fromInclusive);
    const toExclusive = Date.parse(query.dateRange.toExclusive);
    return source.tickets.filter((ticket) => {
      const createdAt = Date.parse(ticket.createdAt);
      return createdAt >= fromInclusive && createdAt < toExclusive;
    });
  }

  private async hydrateDrilldownRows(
    ids: readonly number[],
    cutoff: ReturnType<ReportStateReconstructor["reconstructCutoffState"]>,
    budget: ReportWorkBudget,
    signal?: AbortSignal,
  ): Promise<IReportDetailRepositoryResult<readonly IReportDrilldownRow[]>> {
    const result = await this.dataRepository.loadTicketRows(ids, budget, signal, "rep.drilldown");
    const rowById = new Map(result.value.map((row) => [row.ticketId, row]));
    const invalidIds = new Set(result.quarantineEvidence.ticketIds);
    const rows = ids.filter((id) => !invalidIds.has(id)).map((id) => {
      const row = rowById.get(id);
      if (!row) throw new Error("REPORT_DETAIL_SOURCE_INVALID");
      return {
        ...row,
        status: cutoff.ticketStatusByTicketId.get(id),
        slaStatus: cutoff.slaStatusByTicketId.get(id),
      };
    }).sort((left, right) => left.ticketId - right.ticketId);
    return { value: rows, quarantineEvidence: result.quarantineEvidence };
  }

  private finalizeQuality(
    source: IReportSourceData,
    detailEvidence: readonly IReportQuarantineEvidence[],
  ): { readonly dataQuality: IReportDataQuality; readonly excludedTicketIds: ReadonlySet<number> } {
    const quality = ReportSourceQualityPolicy.fromCandidateCount(source.dataQuality.candidateTicketCount);
    quality.merge(source.quarantineEvidence);
    detailEvidence.forEach((evidence) => quality.merge(evidence));
    quality.assertWithinThreshold();
    const dataQuality = quality.snapshot();
    const evidence = quality.evidence();
    if (dataQuality.status === "partial") {
      logReportSourceQuality(dataQuality, evidence, "partial");
    }
    return { dataQuality, excludedTicketIds: new Set(evidence.ticketIds) };
  }

  private logDrilldownTrace(payload: {
    readonly populationKind: ReportDrilldownPopulation["kind"];
    readonly pageSize: number;
    readonly requestedIdCount: number;
    readonly returnedRowCount: number;
    readonly totalItems: number;
    readonly hasNextLink: boolean;
    readonly dataQualityStatus: IReportDataQuality["status"];
    readonly candidateTicketCount: number;
    readonly excludedTicketCount: number;
    readonly sourceCounts: {
      readonly tickets: number;
      readonly ticketSla: number;
      readonly slaEvents: number;
      readonly statusActivities: number;
    };
    readonly durationMs: {
      readonly sourceLoad: number;
      readonly hydrate: number;
      readonly total: number;
    };
  }): void {
    // eslint-disable-next-line no-console
    console.info("[TSS_REP_DRILLDOWN_TRACE]", JSON.stringify({
      timestamp: new Date().toISOString(),
      ...payload,
    }, null, 2));
  }

  private validatePage(page: IReportPageRequest): IReportPageRequest {
    if (!page || !Number.isInteger(page.pageSize) || page.pageSize < 1 || page.pageSize > REPORT_DETAIL_PAGE_SIZE || (page.nextLink !== undefined && (typeof page.nextLink !== "string" || page.nextLink.trim().length === 0))) {
      throw new Error("REPORT_DETAIL_REQUEST_INVALID");
    }
    return page;
  }

  private normalizePopulation(population: ReportDrilldownPopulation): ReportDrilldownPopulation {
    if (!population || typeof population !== "object") throw new Error("REPORT_DETAIL_REQUEST_INVALID");
    if (population.kind === "Metric") return population;
    if (population.kind === "WorkloadEngineer" && typeof population.assigneeEmail === "string" && population.assigneeEmail.trim().length > 0) return { ...population, assigneeEmail: population.assigneeEmail.trim().toLowerCase() };
    if (population.kind === "CustomerProject") {
      const customerCode = this.normalizeOptionalCode(population.customerCode);
      const projectCode = this.normalizeOptionalCode(population.projectCode);
      if (population.isOutOfScope !== undefined && typeof population.isOutOfScope !== "boolean") throw new Error("REPORT_DETAIL_REQUEST_INVALID");
      if (!customerCode && !projectCode && population.isOutOfScope !== true) throw new Error("REPORT_DETAIL_REQUEST_INVALID");
      return {
        kind: "CustomerProject",
        ...(population.isOutOfScope === true ? { isOutOfScope: true } : {}),
        ...(customerCode ? { customerCode } : {}),
        ...(projectCode ? { projectCode } : {}),
      };
    }
    throw new Error("REPORT_DETAIL_REQUEST_INVALID");
  }

  private normalizeOptionalCode(value: unknown): string | undefined {
    if (value === undefined) return undefined;
    if (typeof value !== "string" || value.trim().length === 0) {
      throw new Error("REPORT_DETAIL_REQUEST_INVALID");
    }
    return value.trim();
  }

  private assertUtcInstant(value: unknown): string {
    if (typeof value !== "string" || !Number.isFinite(Date.parse(value)) || new Date(Date.parse(value)).toISOString() !== value) throw new Error("REPORT_DETAIL_REQUEST_INVALID");
    return value;
  }

  private indexUnique<T>(rows: readonly T[], key: (row: T) => number): Map<number, T> {
    const result = new Map<number, T>();
    rows.forEach((row) => {
      const id = key(row);
      if (!Number.isInteger(id) || id <= 0 || result.has(id)) {
        throw new Error("REPORT_DETAIL_SOURCE_INVALID");
      }
      result.set(id, row);
    });
    return result;
  }

  private assertExactKeys<T>(rows: ReadonlyMap<number, T>, ids: readonly number[]): void {
    if (rows.size !== new Set(ids).size || ids.some((id) => !rows.has(id))) {
      throw new Error("REPORT_DETAIL_SOURCE_INVALID");
    }
  }

  private assertSubsetKeys<T>(rows: ReadonlyMap<number, T>, ids: readonly number[]): void {
    const allowed = new Set(ids);
    rows.forEach((_row, id) => {
      if (!allowed.has(id)) throw new Error("REPORT_DETAIL_SOURCE_INVALID");
    });
  }
}

export default ReportDetailReadService;
