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
  `${REPORT_DETAIL_TICKET_FIELDS.customer}/CustomerName`,
  `${REPORT_DETAIL_TICKET_FIELDS.project}/Id`,
  `${REPORT_DETAIL_TICKET_FIELDS.project}/ProjectCode`,
  `${REPORT_DETAIL_TICKET_FIELDS.project}/ProjectName`,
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

export class SharePointReportDetailRepository extends ListRepository implements IReportDetailRepository, IReportSlaRiskDetailRepository {
  private readonly queryBuilder = new ReportDetailQueryBuilder();
  private readonly mapper = new ReportDetailSharePointMapper();

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async loadTicketRows(ids: readonly number[], budget: IReportWorkBudgetPort, signal?: AbortSignal): Promise<IReportDetailRepositoryResult<readonly IReportDrilldownRow[]>> {
    const rows = await this.readRowsByTicketIds(ids, budget, "tickets", REPORT_DETAIL_LISTS.tickets, {
      select: TICKET_SELECT,
      expand: TICKET_EXPAND,
      filter: (pageIds) => this.queryBuilder.ticketIds(pageIds),
      orderBy: [{ field: REPORT_DETAIL_TICKET_FIELDS.id, ascending: true }],
    }, signal);
    return this.mapResult(ids, rows, (row) => this.mapper.mapDrilldown(row));
  }

  public async loadSlaRiskTicketRows(ids: readonly number[], budget: IReportWorkBudgetPort, signal?: AbortSignal): Promise<IReportDetailRepositoryResult<readonly IReportSlaRiskTicketRow[]>> {
    const rows = await this.readRowsByTicketIds(ids, budget, "tickets", REPORT_DETAIL_LISTS.tickets, {
      select: SLA_RISK_TICKET_SELECT,
      expand: TICKET_EXPAND,
      filter: (pageIds) => this.queryBuilder.ticketIds(pageIds),
      orderBy: [{ field: REPORT_DETAIL_TICKET_FIELDS.id, ascending: true }],
    }, signal);
    return this.mapResult(ids, rows, (row) => this.mapper.mapSlaRiskTicket(row));
  }

  public async loadSlaRows(ids: readonly number[], budget: IReportWorkBudgetPort, signal?: AbortSignal): Promise<IReportDetailRepositoryResult<readonly IReportTicketSlaDetail[]>> {
    const rows = await this.readRowsByTicketIds(ids, budget, "related", REPORT_DETAIL_LISTS.ticketSla, {
      select: SLA_SELECT,
      expand: [REPORT_DETAIL_SLA_FIELDS.ticket],
      filter: (pageIds) => this.queryBuilder.ticketSlaIds(pageIds),
      orderBy: [{ field: REPORT_DETAIL_SLA_FIELDS.ticket, ascending: true }],
    }, signal);
    return this.mapResult(ids, rows, (row) => this.mapper.mapSlaDetail(row));
  }

  public async loadWorklogs(request: {
    readonly ticketIds: readonly number[];
    readonly fromInclusiveUtc: string;
    readonly toExclusiveUtc: string;
    readonly budget: IReportWorkBudgetPort;
    readonly signal?: AbortSignal;
  }): Promise<IReportDetailRepositoryResult<readonly IReportWorklogRecord[]>> {
    const rawRows: Record<string, unknown>[] = [];
    for (const idsPage of this.chunks(request.ticketIds)) {
      const rows = await this.readAllPages(REPORT_DETAIL_LISTS.ticketActivities, {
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
      rawRows.push(...rows);
    }
    return this.mapResult(request.ticketIds, rawRows, (row) => this.mapper.mapWorklog(row));
  }

  public async loadSlaTimelineSource(request: {
    readonly ticketIds: readonly number[];
    readonly fromInclusiveUtc: string;
    readonly toExclusiveUtc: string;
    readonly budget: IReportWorkBudgetPort;
    readonly signal?: AbortSignal;
  }): Promise<IReportDetailRepositoryResult<IReportSlaTimelineSourceData>> {
    if (request.ticketIds.length === 0) {
      return {
        value: { events: [], ticketSla: [], slaDefinitions: [], escalations: [] },
        quarantineEvidence: { ticketIds: [], reasonCounts: {}, listCounts: {} },
      };
    }

    const ticketSlaRows = await this.readRowsByTicketIds(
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
    const ticketSla = this.mapRows(ticketSlaRows, (row) => this.mapper.mapTicketSlaReference(row), quality);
    const definitionIds = Array.from(new Set(ticketSla.map((row) => row.slaDefinitionId)));
    const definitionRows = await this.readRowsByIds(
      definitionIds,
      request.budget,
      REPORT_DETAIL_LISTS.slaDefinitions,
      request.signal,
    );

    const eventRows = await this.readRowsByTicketIds(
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
    );

    const escalationRows = await this.readRowsByTicketIds(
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
    );

    const slaDefinitions = this.mapDefinitionRows(definitionRows, ticketSla, quality);
    const events = this.mapRows(eventRows, (row) => this.mapper.mapSlaTimelineEvent(row), quality);
    const escalations = this.mapRows(escalationRows, (row) => this.mapper.mapEscalation(row), quality);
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
  ): Promise<readonly Record<string, unknown>[]> {
    const results: Record<string, unknown>[] = [];
    for (const idsPage of this.chunks(ids)) {
      const rows = await this.readAllPages(listTitle, {
          select: query.select,
          expand: query.expand,
          filter: query.filter(idsPage),
          orderBy: query.orderBy,
          top: query.top ?? idsPage.length,
        }, budget, kind, signal);
      results.push(...rows);
    }
    return results;
  }

  private async readRowsByIds(
    ids: readonly number[],
    budget: IReportWorkBudgetPort,
    listTitle: string,
    signal?: AbortSignal,
  ): Promise<readonly Record<string, unknown>[]> {
    const results: Record<string, unknown>[] = [];
    for (const idsPage of this.chunks(ids)) {
      const rows = await this.readAllPages(listTitle, {
        select: SLA_DEFINITION_SELECT,
        expand: [REPORT_DETAIL_SLA_DEFINITION_FIELDS.severity],
        filter: this.queryBuilder.slaDefinitionIds(idsPage),
        orderBy: [{ field: REPORT_DETAIL_SLA_DEFINITION_FIELDS.id, ascending: true }],
        top: idsPage.length,
      }, budget, "related", signal);
      results.push(...rows);
    }
    return results;
  }

  private async readAllPages(
    listTitle: string,
    options: { readonly select: string[]; readonly expand: string[]; readonly filter: string; readonly orderBy: Array<{ readonly field: string; readonly ascending: boolean }>; readonly top: number },
    budget: IReportWorkBudgetPort,
    kind: "tickets" | "related",
    signal?: AbortSignal,
  ): Promise<readonly Record<string, unknown>[]> {
    const rows: Record<string, unknown>[] = [];
    const visitedNextLinks = new Set<string>();
    let nextLink: string | undefined;
    do {
      const page = await this.readPage(listTitle, nextLink, options, budget, kind, signal);
      rows.push(...page.items);
      if (page.nextLink) {
        if (visitedNextLinks.has(page.nextLink)) {
          throw new Error("REPORT_DETAIL_CONTINUATION_REPEATED");
        }
        visitedNextLinks.add(page.nextLink);
      }
      nextLink = page.nextLink;
    } while (nextLink);
    return rows;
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

}

export default SharePointReportDetailRepository;
