import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import {
  REPORT_DETAIL_ACTIVITY_FIELDS,
  REPORT_DETAIL_NOTIFICATION_FIELDS,
  REPORT_DETAIL_LISTS,
  REPORT_DETAIL_PAGE_SIZE,
  REPORT_DETAIL_SLA_DEFINITION_FIELDS,
  REPORT_DETAIL_SLA_EVENT_FIELDS,
  REPORT_DETAIL_SLA_FIELDS,
  REPORT_DETAIL_TICKET_FIELDS,
} from "../config/reportDetailSharePointSchema";
import ReportDetailQueryBuilder from "./ReportDetailQueryBuilder";
import ReportDetailSharePointMapper from "./ReportDetailSharePointMapper";
import type {
  IReportDrilldownRow,
  IReportSlaTimelineSourceData,
  IReportTicketSlaDetail,
  IReportWorklogRecord,
} from "../domain/models/ReportDetailModels";
import type { IReportDetailRepository, IReportSlaRiskDetailRepository, IReportSlaRiskTicketRow } from "./interfaces/IReportDetailRepository";
import type { IReportWorkBudgetPort } from "./interfaces/IReportRepository";
import ReportSourceQualityPolicy from "../domain/policies/ReportSourceQualityPolicy";
import { isReportSourceRowValidationError } from "./ReportSourceRowValidationError";
import type { IReportDetailRepositoryResult } from "./interfaces/IReportDetailRepository";

const TICKET_SELECT = [
  REPORT_DETAIL_TICKET_FIELDS.id,
  REPORT_DETAIL_TICKET_FIELDS.ticketCode,
  REPORT_DETAIL_TICKET_FIELDS.status,
  REPORT_DETAIL_TICKET_FIELDS.created,
  REPORT_DETAIL_TICKET_FIELDS.resolvedAt,
  REPORT_DETAIL_TICKET_FIELDS.closedAt,
  `${REPORT_DETAIL_TICKET_FIELDS.customer}/Id`,
  `${REPORT_DETAIL_TICKET_FIELDS.customer}/CustomerCode`,
  `${REPORT_DETAIL_TICKET_FIELDS.customer}/Title`,
  `${REPORT_DETAIL_TICKET_FIELDS.project}/Id`,
  `${REPORT_DETAIL_TICKET_FIELDS.project}/ProjectCode`,
  `${REPORT_DETAIL_TICKET_FIELDS.project}/Title`,
  REPORT_DETAIL_TICKET_FIELDS.serialNumber,
  REPORT_DETAIL_TICKET_FIELDS.scopeResolutionState,
  `${REPORT_DETAIL_TICKET_FIELDS.severity}/Id`,
  `${REPORT_DETAIL_TICKET_FIELDS.severity}/SeverityCode`,
  `${REPORT_DETAIL_TICKET_FIELDS.primaryAssignee}/Id`,
  `${REPORT_DETAIL_TICKET_FIELDS.primaryAssignee}/EMail`,
  REPORT_DETAIL_TICKET_FIELDS.ticketType,
];

const SLA_RISK_TICKET_SELECT = [
  ...TICKET_SELECT,
  `${REPORT_DETAIL_TICKET_FIELDS.severity}/Level`,
];

const TICKET_EXPAND = [
  REPORT_DETAIL_TICKET_FIELDS.customer,
  REPORT_DETAIL_TICKET_FIELDS.project,
  REPORT_DETAIL_TICKET_FIELDS.severity,
  REPORT_DETAIL_TICKET_FIELDS.primaryAssignee,
];

const SLA_SELECT = [
  REPORT_DETAIL_SLA_FIELDS.id,
  `${REPORT_DETAIL_SLA_FIELDS.ticket}/Id`,
  REPORT_DETAIL_SLA_FIELDS.status,
  REPORT_DETAIL_SLA_FIELDS.responseMinutesActual,
  REPORT_DETAIL_SLA_FIELDS.resolutionMinutesActual,
  REPORT_DETAIL_SLA_FIELDS.responseDueAt,
  REPORT_DETAIL_SLA_FIELDS.resolutionDueAt,
];

const WORKLOG_SELECT = [
  REPORT_DETAIL_ACTIVITY_FIELDS.id,
  `${REPORT_DETAIL_ACTIVITY_FIELDS.ticket}/Id`,
  REPORT_DETAIL_ACTIVITY_FIELDS.activityType,
  REPORT_DETAIL_ACTIVITY_FIELDS.durationMinutes,
  REPORT_DETAIL_ACTIVITY_FIELDS.occurredAt,
  REPORT_DETAIL_ACTIVITY_FIELDS.newValueJson,
];

const TIMELINE_TICKET_SLA_SELECT = [
  REPORT_DETAIL_SLA_FIELDS.id,
  `${REPORT_DETAIL_SLA_FIELDS.ticket}/Id`,
  `${REPORT_DETAIL_SLA_FIELDS.definition}/Id`,
  REPORT_DETAIL_SLA_FIELDS.policyRevisionLabel,
  "Created",
];

const SLA_DEFINITION_SELECT = [
  REPORT_DETAIL_SLA_DEFINITION_FIELDS.id,
  REPORT_DETAIL_SLA_DEFINITION_FIELDS.code,
  REPORT_DETAIL_SLA_DEFINITION_FIELDS.revisionLabel,
  `${REPORT_DETAIL_SLA_DEFINITION_FIELDS.severity}/Level`,
];

const TIMELINE_EVENT_SELECT = [
  REPORT_DETAIL_SLA_EVENT_FIELDS.id,
  `${REPORT_DETAIL_SLA_EVENT_FIELDS.ticket}/Id`,
  `${REPORT_DETAIL_SLA_EVENT_FIELDS.ticketSla}/Id`,
  REPORT_DETAIL_SLA_EVENT_FIELDS.eventType,
  REPORT_DETAIL_SLA_EVENT_FIELDS.occurredAt,
];

const ESCALATION_SELECT = [
  REPORT_DETAIL_NOTIFICATION_FIELDS.id,
  REPORT_DETAIL_NOTIFICATION_FIELDS.sourceModule,
  `${REPORT_DETAIL_NOTIFICATION_FIELDS.ticket}/Id`,
  `${REPORT_DETAIL_NOTIFICATION_FIELDS.ticketSla}/Id`,
  REPORT_DETAIL_NOTIFICATION_FIELDS.actionType,
  REPORT_DETAIL_NOTIFICATION_FIELDS.status,
  REPORT_DETAIL_NOTIFICATION_FIELDS.sentAt,
];

const nowMs = (): number =>
  typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : Date.now();

interface IReportDetailReadTrace {
  readonly rows: readonly Record<string, unknown>[];
  readonly pageCount: number;
  readonly rawRowCount: number;
  readonly top: number;
}

export class SharePointReportDetailRepository extends ListRepository implements IReportDetailRepository, IReportSlaRiskDetailRepository {
  private readonly queryBuilder = new ReportDetailQueryBuilder();
  private readonly mapper = new ReportDetailSharePointMapper();

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async loadTicketRows(ids: readonly number[], budget: IReportWorkBudgetPort, signal?: AbortSignal, diagnosticTag?: "rep.drilldown"): Promise<IReportDetailRepositoryResult<readonly IReportDrilldownRow[]>> {
    const startedAt = nowMs();
    const read = await this.readRowsByTicketIds(ids, budget, "tickets", REPORT_DETAIL_LISTS.tickets, {
      select: TICKET_SELECT,
      expand: TICKET_EXPAND,
      filter: (pageIds) => this.queryBuilder.ticketIds(pageIds),
      orderBy: [{ field: REPORT_DETAIL_TICKET_FIELDS.id, ascending: true }],
    }, signal, diagnosticTag);
    const result = this.mapResult(ids, read.rows, (row) => this.mapper.mapDrilldown(row));
    if (diagnosticTag === "rep.drilldown") {
      this.logDetailFetchTrace({
        listTitle: REPORT_DETAIL_LISTS.tickets,
        kind: "tickets",
        pageCount: read.pageCount,
        rawRowCount: read.rawRowCount,
        mappedRowCount: result.value.length,
        top: read.top,
        durationMs: Math.round(nowMs() - startedAt),
      });
    }
    return result;
  }

  public async loadSlaRiskTicketRows(ids: readonly number[], budget: IReportWorkBudgetPort, signal?: AbortSignal, diagnosticTag?: "rep.drilldown"): Promise<IReportDetailRepositoryResult<readonly IReportSlaRiskTicketRow[]>> {
    const startedAt = nowMs();
    const read = await this.readRowsByTicketIds(ids, budget, "tickets", REPORT_DETAIL_LISTS.tickets, {
      select: SLA_RISK_TICKET_SELECT,
      expand: TICKET_EXPAND,
      filter: (pageIds) => this.queryBuilder.ticketIds(pageIds),
      orderBy: [{ field: REPORT_DETAIL_TICKET_FIELDS.id, ascending: true }],
    }, signal, diagnosticTag);
    const result = this.mapResult(ids, read.rows, (row) => this.mapper.mapSlaRiskTicket(row));
    if (diagnosticTag === "rep.drilldown") {
      this.logDetailFetchTrace({
        listTitle: REPORT_DETAIL_LISTS.tickets,
        kind: "tickets",
        pageCount: read.pageCount,
        rawRowCount: read.rawRowCount,
        mappedRowCount: result.value.length,
        top: read.top,
        durationMs: Math.round(nowMs() - startedAt),
      });
    }
    return result;
  }

  public async loadSlaRows(ids: readonly number[], budget: IReportWorkBudgetPort, signal?: AbortSignal, diagnosticTag?: "rep.drilldown"): Promise<IReportDetailRepositoryResult<readonly IReportTicketSlaDetail[]>> {
    const startedAt = nowMs();
    const read = await this.readRowsByTicketIds(ids, budget, "related", REPORT_DETAIL_LISTS.ticketSla, {
      select: SLA_SELECT,
      expand: [REPORT_DETAIL_SLA_FIELDS.ticket],
      filter: (pageIds) => this.queryBuilder.ticketSlaIds(pageIds),
      orderBy: [{ field: REPORT_DETAIL_SLA_FIELDS.ticket, ascending: true }],
    }, signal, diagnosticTag);
    const result = this.mapResult(ids, read.rows, (row) => this.mapper.mapSlaDetail(row));
    if (diagnosticTag === "rep.drilldown") {
      this.logDetailFetchTrace({
        listTitle: REPORT_DETAIL_LISTS.ticketSla,
        kind: "related",
        pageCount: read.pageCount,
        rawRowCount: read.rawRowCount,
        mappedRowCount: result.value.length,
        top: read.top,
        durationMs: Math.round(nowMs() - startedAt),
      });
    }
    return result;
  }

  public async loadWorklogs(request: {
    readonly ticketIds: readonly number[];
    readonly fromInclusiveUtc: string;
    readonly toExclusiveUtc: string;
    readonly budget: IReportWorkBudgetPort;
    readonly signal?: AbortSignal;
  }, diagnosticTag?: "rep.drilldown"): Promise<IReportDetailRepositoryResult<readonly IReportWorklogRecord[]>> {
    const startedAt = nowMs();
    const rawRows: Record<string, unknown>[] = [];
    let pageCount = 0;
    let maxTop = 0;
    for (const idsPage of this.chunks(request.ticketIds)) {
      const read = await this.readAllPages(REPORT_DETAIL_LISTS.ticketActivities, {
        select: WORKLOG_SELECT,
        expand: [REPORT_DETAIL_ACTIVITY_FIELDS.ticket],
        filter: this.queryBuilder.worklogs(
          idsPage,
          request.fromInclusiveUtc,
          request.toExclusiveUtc,
        ),
        orderBy: [
          { field: REPORT_DETAIL_ACTIVITY_FIELDS.occurredAt, ascending: true },
          { field: REPORT_DETAIL_ACTIVITY_FIELDS.id, ascending: true },
        ],
        top: REPORT_DETAIL_PAGE_SIZE,
      }, request.budget, "related", request.signal);
      rawRows.push(...read.rows);
      pageCount += read.pageCount;
      maxTop = Math.max(maxTop, read.top);
    }
    const result = this.mapResult(request.ticketIds, rawRows, (row) => this.mapper.mapWorklog(row));
    if (diagnosticTag === "rep.drilldown") {
      this.logDetailFetchTrace({
        listTitle: REPORT_DETAIL_LISTS.ticketActivities,
        kind: "related",
        pageCount,
        rawRowCount: rawRows.length,
        mappedRowCount: result.value.length,
        top: maxTop,
        durationMs: Math.round(nowMs() - startedAt),
      });
    }
    return result;
  }

  public async loadSlaTimelineSource(request: {
    readonly ticketIds: readonly number[];
    readonly fromInclusiveUtc: string;
    readonly toExclusiveUtc: string;
    readonly budget: IReportWorkBudgetPort;
    readonly signal?: AbortSignal;
  }, diagnosticTag?: "rep.drilldown"): Promise<IReportDetailRepositoryResult<IReportSlaTimelineSourceData>> {
    if (request.ticketIds.length === 0) {
      return {
        value: { events: [], ticketSla: [], slaDefinitions: [], escalations: [] },
        quarantineEvidence: { ticketIds: [], reasonCounts: {}, listCounts: {} },
      };
    }

    const ticketSlaStartedAt = nowMs();
    const ticketSlaRead = await this.readRowsByTicketIds(
      request.ticketIds,
      request.budget,
      "related",
      REPORT_DETAIL_LISTS.ticketSla,
      {
        select: TIMELINE_TICKET_SLA_SELECT,
        expand: [REPORT_DETAIL_SLA_FIELDS.ticket, REPORT_DETAIL_SLA_FIELDS.definition],
        filter: (pageIds) => this.queryBuilder.ticketSlaIds(pageIds),
        orderBy: [
          { field: REPORT_DETAIL_SLA_FIELDS.ticket, ascending: true },
          { field: REPORT_DETAIL_SLA_FIELDS.id, ascending: true },
        ],
        top: REPORT_DETAIL_PAGE_SIZE,
      },
      request.signal,
    );
    const quality = ReportSourceQualityPolicy.fromCandidateCount(new Set(request.ticketIds).size);
    const ticketSla = this.mapRows(ticketSlaRead.rows, (row) => this.mapper.mapTicketSlaReference(row), quality);
    if (diagnosticTag === "rep.drilldown") {
      this.logDetailFetchTrace({
        listTitle: REPORT_DETAIL_LISTS.ticketSla,
        kind: "related",
        pageCount: ticketSlaRead.pageCount,
        rawRowCount: ticketSlaRead.rawRowCount,
        mappedRowCount: ticketSla.length,
        top: ticketSlaRead.top,
        durationMs: Math.round(nowMs() - ticketSlaStartedAt),
      });
    }
    const definitionIds = Array.from(new Set(ticketSla.map((row) => row.slaDefinitionId)));
    const definitionStartedAt = nowMs();
    const eventStartedAt = definitionStartedAt;
    const escalationStartedAt = definitionStartedAt;
    const [definitionRead, eventRead, escalationRead] = await Promise.all([
      this.readRowsByIds(
        definitionIds,
        request.budget,
        REPORT_DETAIL_LISTS.slaDefinitions,
        request.signal,
      ),
      this.readRowsByTicketIds(
        request.ticketIds,
        request.budget,
        "related",
        REPORT_DETAIL_LISTS.ticketSlaEvents,
        {
          select: TIMELINE_EVENT_SELECT,
          expand: [REPORT_DETAIL_SLA_EVENT_FIELDS.ticket, REPORT_DETAIL_SLA_EVENT_FIELDS.ticketSla],
          filter: (pageIds) => this.queryBuilder.slaTimelineEvents(
            pageIds,
            request.fromInclusiveUtc,
            request.toExclusiveUtc,
          ),
          orderBy: [
            { field: REPORT_DETAIL_SLA_EVENT_FIELDS.occurredAt, ascending: true },
            { field: REPORT_DETAIL_SLA_EVENT_FIELDS.id, ascending: true },
          ],
          top: REPORT_DETAIL_PAGE_SIZE,
        },
        request.signal,
      ),
      this.readRowsByTicketIds(
        request.ticketIds,
        request.budget,
        "related",
        REPORT_DETAIL_LISTS.notificationLogs,
        {
          select: ESCALATION_SELECT,
          expand: [REPORT_DETAIL_NOTIFICATION_FIELDS.ticket, REPORT_DETAIL_NOTIFICATION_FIELDS.ticketSla],
          filter: (pageIds) => this.queryBuilder.slaEscalations(
            pageIds,
            request.fromInclusiveUtc,
            request.toExclusiveUtc,
          ),
          orderBy: [
            { field: REPORT_DETAIL_NOTIFICATION_FIELDS.sentAt, ascending: true },
            { field: REPORT_DETAIL_NOTIFICATION_FIELDS.id, ascending: true },
          ],
          top: REPORT_DETAIL_PAGE_SIZE,
        },
        request.signal,
      ),
    ]);

    const slaDefinitions = this.mapDefinitionRows(definitionRead.rows, ticketSla, quality);
    if (diagnosticTag === "rep.drilldown") {
      this.logDetailFetchTrace({
        listTitle: REPORT_DETAIL_LISTS.slaDefinitions,
        kind: "related",
        pageCount: definitionRead.pageCount,
        rawRowCount: definitionRead.rawRowCount,
        mappedRowCount: slaDefinitions.length,
        top: definitionRead.top,
        durationMs: Math.round(nowMs() - definitionStartedAt),
      });
    }
    const events = this.mapRows(eventRead.rows, (row) => this.mapper.mapSlaTimelineEvent(row), quality);
    if (diagnosticTag === "rep.drilldown") {
      this.logDetailFetchTrace({
        listTitle: REPORT_DETAIL_LISTS.ticketSlaEvents,
        kind: "related",
        pageCount: eventRead.pageCount,
        rawRowCount: eventRead.rawRowCount,
        mappedRowCount: events.length,
        top: eventRead.top,
        durationMs: Math.round(nowMs() - eventStartedAt),
      });
    }
    const escalations = this.mapRows(escalationRead.rows, (row) => this.mapper.mapEscalation(row), quality);
    if (diagnosticTag === "rep.drilldown") {
      this.logDetailFetchTrace({
        listTitle: REPORT_DETAIL_LISTS.notificationLogs,
        kind: "related",
        pageCount: escalationRead.pageCount,
        rawRowCount: escalationRead.rawRowCount,
        mappedRowCount: escalations.length,
        top: escalationRead.top,
        durationMs: Math.round(nowMs() - escalationStartedAt),
      });
    }
    const includedTicketSla = ticketSla.filter((row) => !quality.isQuarantined(row.ticketId));
    const includedDefinitionIds = new Set(includedTicketSla.map((row) => row.slaDefinitionId));
    return {
      value: {
        ticketSla: includedTicketSla,
        slaDefinitions: slaDefinitions.filter((row) => includedDefinitionIds.has(row.slaDefinitionId)),
        events: events.filter((row) => !quality.isQuarantined(row.ticketId)),
        escalations: escalations.filter((row) => !quality.isQuarantined(row.ticketId)),
      },
      quarantineEvidence: quality.evidence(),
    };
  }

  private mapResult<T>(
    candidateIds: readonly number[],
    rows: readonly Record<string, unknown>[],
    map: (row: Record<string, unknown>) => T,
  ): IReportDetailRepositoryResult<readonly T[]> {
    const quality = ReportSourceQualityPolicy.fromCandidateCount(new Set(candidateIds).size);
    const value = this.mapRows(rows, map, quality)
      .filter((row) => !quality.isQuarantined(this.ticketIdOf(row)));
    return { value, quarantineEvidence: quality.evidence() };
  }

  private mapRows<T>(
    rows: readonly Record<string, unknown>[],
    map: (row: Record<string, unknown>) => T,
    quality: ReportSourceQualityPolicy,
  ): T[] {
    const mapped: T[] = [];
    rows.forEach((row) => {
      try {
        mapped.push(map(row));
      } catch (error) {
        if (!isReportSourceRowValidationError(error)) throw error;
        if (error.ticketId === undefined) throw new Error("REPORT_SOURCE_RELATION_UNATTRIBUTED");
        quality.quarantine(
          error.ticketId,
          error.reason,
          error.listCode,
          `${error.listCode}:${error.itemId ?? "unknown"}:${error.fieldCode}:${error.reason}`,
          error.toQuarantineViolation(),
        );
      }
    });
    return mapped;
  }

  private mapDefinitionRows(
    rows: readonly Record<string, unknown>[],
    ticketSla: readonly IReportSlaTimelineSourceData["ticketSla"][number][],
    quality: ReportSourceQualityPolicy,
  ): IReportSlaTimelineSourceData["slaDefinitions"][number][] {
    const mapped: IReportSlaTimelineSourceData["slaDefinitions"][number][] = [];
    rows.forEach((row) => {
      try {
        mapped.push(this.mapper.mapSlaDefinitionVersion(row));
      } catch (error) {
        if (!isReportSourceRowValidationError(error)) throw error;
        const definitionId = error.itemId;
        const owners = definitionId === undefined
          ? []
          : ticketSla.filter((reference) => reference.slaDefinitionId === definitionId);
        if (owners.length === 0) throw new Error("REPORT_SOURCE_RELATION_UNATTRIBUTED");
        owners.forEach((owner) => quality.quarantine(
          owner.ticketId,
          error.reason,
          error.listCode,
          `${error.listCode}:${definitionId}:${error.fieldCode}:${error.reason}`,
          error.toQuarantineViolation(owner.ticketId),
        ));
      }
    });
    return mapped;
  }

  private ticketIdOf(value: unknown): number {
    if (typeof value !== "object" || value === null) throw new Error("REPORT_DETAIL_SOURCE_INVALID");
    const ticketId = (value as { readonly ticketId?: unknown }).ticketId;
    if (typeof ticketId !== "number" || !Number.isInteger(ticketId) || ticketId <= 0) {
      throw new Error("REPORT_DETAIL_SOURCE_INVALID");
    }
    return ticketId;
  }

  private async readRowsByTicketIds(
    ids: readonly number[],
    budget: IReportWorkBudgetPort,
    kind: "tickets" | "related",
    listTitle: string,
    query: {
      readonly select: string[];
      readonly expand: string[];
      readonly filter: (ids: readonly number[]) => string;
      readonly orderBy: Array<{ readonly field: string; readonly ascending: boolean }>;
      readonly top?: number;
    },
    signal?: AbortSignal,
    diagnosticTag?: "rep.drilldown",
  ): Promise<IReportDetailReadTrace> {
    const results: Record<string, unknown>[] = [];
    let pageCount = 0;
    let maxTop = 0;
    const chunkList = this.chunks(ids);

    if (diagnosticTag === "rep.drilldown" || chunkList.length > 1) {
      // eslint-disable-next-line no-console
      console.info("[TSS_REP_DETAIL_CHUNKS_START]", JSON.stringify({
        timestamp: new Date().toISOString(),
        listTitle,
        kind,
        totalTicketIds: ids.length,
        totalChunks: chunkList.length,
        chunkSize: 20,
      }, null, 2));
    }

    for (let index = 0; index < chunkList.length; index++) {
      const idsPage = chunkList[index];
      const chunkStartedAt = nowMs();
      const read = await this.readAllPages(listTitle, {
          select: query.select,
          expand: query.expand,
          filter: query.filter(idsPage),
          orderBy: query.orderBy,
          top: query.top ?? idsPage.length,
        }, budget, kind, signal);
      results.push(...read.rows);
      pageCount += read.pageCount;
      maxTop = Math.max(maxTop, read.top);

      if (diagnosticTag === "rep.drilldown" || chunkList.length > 1) {
        // eslint-disable-next-line no-console
        console.info(`[TSS_REP_DETAIL_CHUNK_${index + 1}_OF_${chunkList.length}]`, JSON.stringify({
          timestamp: new Date().toISOString(),
          listTitle,
          chunkIndex: index + 1,
          totalChunks: chunkList.length,
          chunkIdsCount: idsPage.length,
          returnedRowCount: read.rows.length,
          chunkDurationMs: Math.round(nowMs() - chunkStartedAt),
        }, null, 2));
      }
    }
    return { rows: results, pageCount, rawRowCount: results.length, top: maxTop };
  }

  private async readRowsByIds(
    ids: readonly number[],
    budget: IReportWorkBudgetPort,
    listTitle: string,
    signal?: AbortSignal,
  ): Promise<IReportDetailReadTrace> {
    const results: Record<string, unknown>[] = [];
    let pageCount = 0;
    let maxTop = 0;
    for (const idsPage of this.chunks(ids)) {
      const read = await this.readAllPages(listTitle, {
        select: SLA_DEFINITION_SELECT,
        expand: [REPORT_DETAIL_SLA_DEFINITION_FIELDS.severity],
        filter: this.queryBuilder.slaDefinitionIds(idsPage),
        orderBy: [{ field: REPORT_DETAIL_SLA_DEFINITION_FIELDS.id, ascending: true }],
        top: idsPage.length,
      }, budget, "related", signal);
      results.push(...read.rows);
      pageCount += read.pageCount;
      maxTop = Math.max(maxTop, read.top);
    }
    return { rows: results, pageCount, rawRowCount: results.length, top: maxTop };
  }

  private async readAllPages(
    listTitle: string,
    options: { readonly select: string[]; readonly expand: string[]; readonly filter: string; readonly orderBy: Array<{ readonly field: string; readonly ascending: boolean }>; readonly top: number },
    budget: IReportWorkBudgetPort,
    kind: "tickets" | "related",
    signal?: AbortSignal,
  ): Promise<IReportDetailReadTrace> {
    const rows: Record<string, unknown>[] = [];
    const visitedNextLinks = new Set<string>();
    let nextLink: string | undefined;
    let pageCount = 0;
    do {
      const page = await this.readPage(listTitle, nextLink, options, budget, kind, signal);
      rows.push(...page.items);
      pageCount += 1;
      if (page.nextLink) {
        if (visitedNextLinks.has(page.nextLink)) {
          throw new Error("REPORT_DETAIL_CONTINUATION_REPEATED");
        }
        visitedNextLinks.add(page.nextLink);
      }
      nextLink = page.nextLink;
    } while (nextLink);
    return {
      rows,
      pageCount,
      rawRowCount: rows.length,
      top: options.top,
    };
  }

  private async readPage(
    listTitle: string,
    nextLink: string | undefined,
    options: { readonly select: string[]; readonly expand: string[]; readonly filter: string; readonly orderBy: Array<{ readonly field: string; readonly ascending: boolean }>; readonly top: number },
    budget: IReportWorkBudgetPort,
    kind: "tickets" | "related",
    signal?: AbortSignal,
  ): Promise<{ readonly items: Record<string, unknown>[]; readonly nextLink?: string }> {
    try {
      budget.assertActive();
      const page = nextLink
        ? await this.getItemsByUrl<Record<string, unknown>>(nextLink, signal)
        : await this.getItems<Record<string, unknown>>(listTitle, options, signal);
      if (kind === "tickets") budget.consumeTickets(page.items.length);
      else budget.consumeRelated(page.items.length);
      return page;
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") throw error;
      if (error instanceof Error && /REPORT_(TICKET_BUDGET_EXCEEDED|RELATED_BUDGET_EXCEEDED|TIMEOUT)/.test(error.message)) {
        throw new Error("REPORT_DETAIL_BUDGET_EXCEEDED");
      }
      throw new Error("REPORT_DETAIL_SOURCE_UNAVAILABLE");
    }
  }

  private chunks(ids: readonly number[]): readonly number[][] {
    const result: number[][] = [];
    const normalized = Array.from(new Set(ids));
    normalized.forEach((id) => {
      if (!Number.isInteger(id) || id <= 0) throw new Error("REPORT_DETAIL_SOURCE_INVALID");
    });
    normalized.sort((left, right) => left - right);
    const MAX_IDS_PER_QUERY = 20;
    for (let index = 0; index < normalized.length; index += MAX_IDS_PER_QUERY) {
      result.push(normalized.slice(index, index + MAX_IDS_PER_QUERY));
    }
    return result;
  }

  private logDetailFetchTrace(payload: {
    readonly listTitle: string;
    readonly kind: "tickets" | "related";
    readonly pageCount: number;
    readonly rawRowCount: number;
    readonly mappedRowCount: number;
    readonly top: number;
    readonly durationMs: number;
  }): void {
    // eslint-disable-next-line no-console
    console.info("[TSS_REP_DETAIL_FETCH_TRACE]", JSON.stringify({
      timestamp: new Date().toISOString(),
      ...payload,
    }, null, 2));
  }

}

export default SharePointReportDetailRepository;
