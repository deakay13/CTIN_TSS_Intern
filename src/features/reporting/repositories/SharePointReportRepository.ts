import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";
import ListRepository from "@core/repositories/ListRepository";

import {
  REPORT_ACTIVITY_FIELDS,
  REPORT_STATUS_ACTIVITY_TYPES,
  REPORT_ACTIVITY_PERSISTENCE_STATES,
  REPORT_LISTS,
  REPORT_LEASE_MS,
  REPORT_PAGE_SIZE,
  REPORT_SOURCE_ID_CHUNK_SIZE,
  REPORT_SOURCE_MAX_FILTER_LENGTH,
  REPORT_SLA_EVENT_FIELDS,
  REPORT_SUMMARY_FIELDS,
  REPORT_TICKET_FIELDS,
  REPORT_TICKET_SLA_FIELDS,
} from "../config/reportSharePointSchema";
import ReportSharePointMapper from "./ReportSharePointMapper";
import ReportSourceFilterQueryBuilder from "./ReportSourceFilterQueryBuilder";
import type {
  IAcquireReportLeaseRequest,
  IAcquireReportLeaseResult,
  ICommitReportSummaryRequest,
  ILoadReportSourceRequest,
  IMarkReportFailedRequest,
  IReportRepository,
  IReportSourceData,
  IReportWorkBudgetPort,
} from "./interfaces/IReportRepository";
import type {
  IReportSummaryEnvelope,
  IReportSummaryRecord,
  ReportBuildStatus,
} from "../domain/models/ReportSummary";
import ReportSummarySerializer from "../services/ReportSummarySerializer";
import ReportSourceQualityPolicy from "../domain/policies/ReportSourceQualityPolicy";
import { isReportSourceRowValidationError } from "./ReportSourceRowValidationError";
import { logReportSourceQuality } from "../services/ReportSourceQualityLogger";
import type { IResolvedReportFilter } from "../domain/models/ReportFilterOptions";

const TICKET_SELECT = [
  REPORT_TICKET_FIELDS.id,
  REPORT_TICKET_FIELDS.ticketCode,
  REPORT_TICKET_FIELDS.subject,
  REPORT_TICKET_FIELDS.status,
  REPORT_TICKET_FIELDS.priority,
  REPORT_TICKET_FIELDS.requesterEmail,
  REPORT_TICKET_FIELDS.requesterName,
  `${REPORT_TICKET_FIELDS.customer}/Id`,
  `${REPORT_TICKET_FIELDS.customer}/CustomerCode`,
  `${REPORT_TICKET_FIELDS.customer}/Title`,
  `${REPORT_TICKET_FIELDS.project}/Id`,
  `${REPORT_TICKET_FIELDS.project}/ProjectCode`,
  `${REPORT_TICKET_FIELDS.project}/Title`,
  REPORT_TICKET_FIELDS.serialNumber,
  REPORT_TICKET_FIELDS.scopeResolutionState,
  `${REPORT_TICKET_FIELDS.assignedTeam}/Id`,
  REPORT_TICKET_FIELDS.ticketType,
  REPORT_TICKET_FIELDS.created,
  REPORT_TICKET_FIELDS.firstResponseAt,
  REPORT_TICKET_FIELDS.resolvedAt,
  REPORT_TICKET_FIELDS.closedAt,
  REPORT_TICKET_FIELDS.resolution,
  `${REPORT_TICKET_FIELDS.severity}/Id`,
  `${REPORT_TICKET_FIELDS.severity}/SeverityCode`,
  `${REPORT_TICKET_FIELDS.severity}/Level`,
  `${REPORT_TICKET_FIELDS.primaryAssignee}/Id`,
  `${REPORT_TICKET_FIELDS.primaryAssignee}/EMail`,
  `${REPORT_TICKET_FIELDS.author}/EMail`,
];

const TICKET_SLA_SELECT = [
  REPORT_TICKET_SLA_FIELDS.id,
  `${REPORT_TICKET_SLA_FIELDS.ticketId}/Id`,
  `${REPORT_TICKET_SLA_FIELDS.ticketId}/TicketCode`,
  REPORT_TICKET_SLA_FIELDS.slaStatus,
  REPORT_TICKET_SLA_FIELDS.resolutionDueAt,
];

const ACTIVITY_SELECT = [
  REPORT_ACTIVITY_FIELDS.id,
  `${REPORT_ACTIVITY_FIELDS.ticketId}/Id`,
  `${REPORT_ACTIVITY_FIELDS.ticketId}/TicketCode`,
  REPORT_ACTIVITY_FIELDS.activityType,
  REPORT_ACTIVITY_FIELDS.occurredAt,
  REPORT_ACTIVITY_FIELDS.previousValueJson,
  REPORT_ACTIVITY_FIELDS.newValueJson,
];

const SLA_EVENT_SELECT = [
  REPORT_SLA_EVENT_FIELDS.id,
  `${REPORT_SLA_EVENT_FIELDS.ticketId}/Id`,
  `${REPORT_SLA_EVENT_FIELDS.ticketId}/TicketCode`,
  `${REPORT_SLA_EVENT_FIELDS.ticketSlaId}/Id`,
  REPORT_SLA_EVENT_FIELDS.eventType,
  REPORT_SLA_EVENT_FIELDS.occurredAt,
];

const SUMMARY_SELECT = [
  "Id",
  REPORT_SUMMARY_FIELDS.periodKey,
  REPORT_SUMMARY_FIELDS.metricJson,
  REPORT_SUMMARY_FIELDS.cacheKey,
  REPORT_SUMMARY_FIELDS.buildStatus,
  REPORT_SUMMARY_FIELDS.buildLeaseUntil,
  REPORT_SUMMARY_FIELDS.buildOwnerEmail,
  "Modified",
  "Editor/Title",
];

const nowMs = (): number =>
  typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : Date.now();

export class SharePointReportRepository
  extends ListRepository
  implements IReportRepository {
  private readonly mapper = new ReportSharePointMapper();
  private readonly filterQueryBuilder = new ReportSourceFilterQueryBuilder();
  private readonly serializer = new ReportSummarySerializer();

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async findSummary(
    cacheKey: string,
    signal?: AbortSignal,
  ): Promise<IReportSummaryRecord | undefined> {
    const result = await this.getItems<Record<string, unknown>>(
      REPORT_LISTS.reportSummary,
      {
        select: SUMMARY_SELECT,
        expand: ["Editor"],
        filter: `${REPORT_SUMMARY_FIELDS.cacheKey} eq '${this.escapeODataText(cacheKey)}'`,
        top: 1,
      },
      signal,
    );

    if (result.items.length > 1) {
      throw new Error("REPORT_SUMMARY_CACHE_KEY_NOT_UNIQUE");
    }
    return result.items.length === 0
      ? undefined
      : this.mapper.mapSummary(result.items[0]);
  }

  public async acquireLease(
    request: IAcquireReportLeaseRequest,
  ): Promise<IAcquireReportLeaseResult> {
    const now = Date.now();
    const leaseUntil = new Date(now + REPORT_LEASE_MS).toISOString();
    const buildOwnerEmail = request.buildOwnerEmail.trim().toLowerCase();
    let record = await this.findSummary(request.cacheKey, request.signal);

    if (!record) {
      const createResult = await this.createSummarySeed(
        request,
        buildOwnerEmail,
        leaseUntil,
      );
      record = await this.requireSummary(request.cacheKey, request.signal);
      if (createResult === "created") {
        return { acquired: true, record };
      }
    }

    if (
      record.buildStatus === "Calculating" &&
      record.buildLeaseUntil !== undefined &&
      Date.parse(record.buildLeaseUntil) > now
    ) {
      return {
        acquired: false,
        reason: "BUILD_IN_PROGRESS",
        record,
      };
    }

    const mergeResult = await this.mergeSummary(record.id, record.etag, {
      [REPORT_SUMMARY_FIELDS.buildStatus]: "Calculating",
      [REPORT_SUMMARY_FIELDS.buildLeaseUntil]: leaseUntil,
      [REPORT_SUMMARY_FIELDS.buildOwnerEmail]: buildOwnerEmail,
    });
    if (mergeResult === "conflict") {
      return { acquired: false, reason: "ETAG_CONFLICT" };
    }

    const acquiredRecord = await this.requireSummary(
      request.cacheKey,
      request.signal,
    );
    if (acquiredRecord.etag === record.etag) {
      throw new Error("REPORT_SUMMARY_ETAG_NOT_REFRESHED");
    }
    return { acquired: true, record: acquiredRecord };
  }

  public async loadSourceData(
    request: ILoadReportSourceRequest,
  ): Promise<IReportSourceData> {
    this.assertSourceRequest(request);
    const historicalFilter: IResolvedReportFilter = {
      ...request.filter,
      statuses: [],
      slaStatuses: [],
    };
    const quality = ReportSourceQualityPolicy.fromCandidateIds([]);
    const shouldLogTrace = request.diagnosticTag === "rep.drilldown";

    // Build a bounded candidate union before hydrating report facts.  The old
    // query read every Ticket created before the cutoff, then filtered related
    // lists in the browser.  A reporting period instead needs only tickets
    // created in it, still-active snapshots, and tickets changed in it.
    const [periodTickets, snapshotTickets, statusCandidateRows, slaCandidateRows] = await Promise.all([
      this.readTicketPages(
        this.filterQueryBuilder.ticketCreatedInPeriod(
          historicalFilter,
          request.fromInclusiveUtc,
          request.toExclusiveUtc,
          request.dataScope,
        ), request, quality, shouldLogTrace),
      this.readTicketPages(
        this.filterQueryBuilder.ticketCurrentSnapshot(
          historicalFilter,
          request.toExclusiveUtc,
          request.dataScope,
        ), request, quality, shouldLogTrace),
      this.readPages(
        REPORT_LISTS.ticketActivities,
        {
          select: [
            REPORT_ACTIVITY_FIELDS.id,
            `${REPORT_ACTIVITY_FIELDS.ticketId}/Id`,
            REPORT_ACTIVITY_FIELDS.newValueJson,
            REPORT_ACTIVITY_FIELDS.activityType,
          ],
          expand: [REPORT_ACTIVITY_FIELDS.ticketId],
          filter: `${REPORT_ACTIVITY_FIELDS.occurredAt} ge '${request.fromInclusiveUtc}' and ` +
            `${REPORT_ACTIVITY_FIELDS.occurredAt} le '${request.buildStartedAtUtc}' and ` +
            `(${REPORT_STATUS_ACTIVITY_TYPES.map((type) => `${REPORT_ACTIVITY_FIELDS.activityType} eq '${type}'`).join(" or ")}) and ` +
            `${REPORT_ACTIVITY_FIELDS.persistenceState} eq '${REPORT_ACTIVITY_PERSISTENCE_STATES.completed}'`,
          orderBy: [
            { field: REPORT_ACTIVITY_FIELDS.occurredAt, ascending: true },
            { field: REPORT_ACTIVITY_FIELDS.id, ascending: true },
          ],
        },
        (row) => this.mapper.isStatusTransitionAudit(row.NewValueJson, row.ActivityType)
          ? undefined
          : this.readLookupId(row, REPORT_ACTIVITY_FIELDS.ticketId),
        request.budget, "related", request.signal, quality, undefined, shouldLogTrace,
      ),
      this.readPages(
        REPORT_LISTS.ticketSlaEvents,
        {
          select: [REPORT_SLA_EVENT_FIELDS.id, `${REPORT_SLA_EVENT_FIELDS.ticketId}/Id`],
          expand: [REPORT_SLA_EVENT_FIELDS.ticketId],
          filter: `${REPORT_SLA_EVENT_FIELDS.occurredAt} ge '${request.fromInclusiveUtc}' and ` +
            `${REPORT_SLA_EVENT_FIELDS.occurredAt} lt '${request.toExclusiveUtc}'`,
          orderBy: [
            { field: REPORT_SLA_EVENT_FIELDS.occurredAt, ascending: true },
            { field: REPORT_SLA_EVENT_FIELDS.id, ascending: true },
          ],
        },
        (row) => this.readLookupId(row, REPORT_SLA_EVENT_FIELDS.ticketId),
        request.budget, "related", request.signal, quality, undefined, shouldLogTrace,
      ),
    ]);
    periodTickets.forEach((ticket) => quality.observeCandidate(ticket.id));
    snapshotTickets.forEach((ticket) => quality.observeCandidate(ticket.id));
    statusCandidateRows.forEach((ticketId) => quality.observeCandidate(ticketId));
    slaCandidateRows.forEach((ticketId) => quality.observeCandidate(ticketId));
    // Post-cutoff status changes are needed to rewind existing tickets, but can
    // also discover tickets that did not exist at the report cutoff.
    const tickets = (await this.readTicketsByIds(quality.candidateIds(), request, quality, shouldLogTrace, historicalFilter))
      .filter((ticket) => Date.parse(ticket.createdAt) < Date.parse(request.toExclusiveUtc));
    const ticketIds = new Set(tickets.map((ticket) => ticket.id));

    const ticketSla = await this.readRelatedByTicketIds(
      REPORT_LISTS.ticketSla,
      TICKET_SLA_SELECT,
      [REPORT_TICKET_SLA_FIELDS.ticketId],
      (ids) => this.filterQueryBuilder.ticketSlaByTicketIds(historicalFilter, ids),
      [{ field: REPORT_TICKET_SLA_FIELDS.id, ascending: true }],
      (row) => this.mapper.mapTicketSla(row), Array.from(ticketIds), request, quality, shouldLogTrace,
    );
    const effectiveTicketIds = ticketIds;
    const effectiveTicketSla = ticketSla.filter((row) => effectiveTicketIds.has(row.ticketId));
    this.quarantineDuplicateTicketSla(effectiveTicketSla, quality);

    const [slaEvents, statusActivities] = await Promise.all([
      this.readRelatedByTicketIds(
        REPORT_LISTS.ticketSlaEvents, SLA_EVENT_SELECT,
        [REPORT_SLA_EVENT_FIELDS.ticketId, REPORT_SLA_EVENT_FIELDS.ticketSlaId],
        (ids) => this.filterQueryBuilder.slaEventsByTicketIds(ids, request.buildStartedAtUtc),
        [
          { field: REPORT_SLA_EVENT_FIELDS.occurredAt, ascending: true },
          { field: REPORT_SLA_EVENT_FIELDS.id, ascending: true },
        ],
        (row) => this.mapper.mapSlaEvent(row), Array.from(effectiveTicketIds), request, quality, shouldLogTrace,
      ),
      this.readRelatedByTicketIds(
        REPORT_LISTS.ticketActivities, ACTIVITY_SELECT,
        [REPORT_ACTIVITY_FIELDS.ticketId],
        (ids) => this.filterQueryBuilder.statusActivitiesByTicketIds(
          ids, request.fromInclusiveUtc, request.buildStartedAtUtc),
        [
          { field: REPORT_ACTIVITY_FIELDS.occurredAt, ascending: true },
          { field: REPORT_ACTIVITY_FIELDS.id, ascending: true },
        ],
        (row) => this.mapper.mapStatusActivity(row), Array.from(effectiveTicketIds), request, quality, shouldLogTrace,
      ),
    ]);

    const qualitySnapshot = quality.snapshot();
    if (qualitySnapshot.status === "partial") {
      logReportSourceQuality(
        qualitySnapshot,
        quality.evidence(),
        qualitySnapshot.severity === "significant" ? "thresholdExceeded" : "partial",
      );
    }

    const includedTicketIds = new Set(Array.from(effectiveTicketIds)
      .filter((ticketId) => !quality.isQuarantined(ticketId)));

    return {
      tickets: tickets.filter((row) => includedTicketIds.has(row.id)),
      ticketSla: effectiveTicketSla.filter((row) => includedTicketIds.has(row.ticketId)),
      slaEvents: slaEvents.filter((row) => includedTicketIds.has(row.ticketId)),
      statusActivities: statusActivities.filter((row) => includedTicketIds.has(row.ticketId)),
      dataQuality: quality.snapshot(),
      quarantineEvidence: quality.evidence(),
    };
  }

  private async readTicketPages(
    filter: string,
    request: ILoadReportSourceRequest,
    quality: ReportSourceQualityPolicy,
    shouldLogTrace: boolean,
  ): Promise<IReportSourceData["tickets"]> {
    return this.readPages(
      REPORT_LISTS.tickets,
      {
        select: TICKET_SELECT,
        expand: [
          REPORT_TICKET_FIELDS.customer,
          REPORT_TICKET_FIELDS.project,
          REPORT_TICKET_FIELDS.assignedTeam,
          REPORT_TICKET_FIELDS.severity,
          REPORT_TICKET_FIELDS.primaryAssignee,
          REPORT_TICKET_FIELDS.author,
        ],
        filter,
        orderBy: [
          { field: REPORT_TICKET_FIELDS.created, ascending: true },
          { field: REPORT_TICKET_FIELDS.id, ascending: true },
        ],
      },
      (row) => this.mapper.mapTicket(row),
      request.budget,
      "tickets",
      request.signal,
      quality,
      (row) => this.requireRawTicketId(row.Id),
      shouldLogTrace,
    );
  }

  private async readTicketsByIds(
    ids: readonly number[], request: ILoadReportSourceRequest,
    quality: ReportSourceQualityPolicy,
    shouldLogTrace: boolean,
    filter: ILoadReportSourceRequest["filter"] = request.filter,
  ): Promise<IReportSourceData["tickets"]> {
    const rows: IReportSourceData["tickets"][number][] = [];
    const chunks = this.chunkIdsByFilterBudget(
      ids,
      (chunk) => this.filterQueryBuilder.ticketByIds(filter, chunk, request.dataScope),
    );
    for (const pageIds of chunks) {
      rows.push(...await this.readTicketPages(
        this.filterQueryBuilder.ticketByIds(filter, pageIds, request.dataScope), request, quality, shouldLogTrace));
    }
    return rows;
  }

  private async readRelatedByTicketIds<T>(
    listTitle: string, select: string[], expand: string[],
    filter: (ids: readonly number[]) => string,
    orderBy: Array<{ field: string; ascending: boolean }>,
    map: (row: Record<string, unknown>) => T | undefined,
    ticketIds: readonly number[],
    request: ILoadReportSourceRequest,
    quality: ReportSourceQualityPolicy,
    shouldLogTrace: boolean,
  ): Promise<T[]> {
    const rows: T[] = [];
    for (const ids of this.chunkIds(ticketIds)) {
      rows.push(...await this.readPages(
        listTitle,
        { select, expand, filter: filter(ids), orderBy },
        map,
        request.budget,
        "related",
        request.signal,
        quality,
        undefined,
        shouldLogTrace,
      ));
    }
    return rows;
  }

  private chunkIds(ids: readonly number[]): readonly number[][] {
    const normalized = this.normalizedIds(ids);
    const chunks: number[][] = [];
    for (let index = 0; index < normalized.length; index += REPORT_SOURCE_ID_CHUNK_SIZE) {
      chunks.push(normalized.slice(index, index + REPORT_SOURCE_ID_CHUNK_SIZE));
    }
    return chunks;
  }

  /**
   * Chunks ids by REPORT_SOURCE_ID_CHUNK_SIZE, but shrinks a chunk further
   * whenever combining it with the rest of the filter (e.g. a wide data
   * scope with many customer/project/team ids) would push the resulting
   * $filter past REPORT_SOURCE_MAX_FILTER_LENGTH, which SharePoint's
   * maxQueryStringLength would otherwise reject with a 400.
   */
  private chunkIdsByFilterBudget(
    ids: readonly number[],
    buildFilter: (chunk: readonly number[]) => string,
  ): readonly number[][] {
    const normalized = this.normalizedIds(ids);
    const chunks: number[][] = [];
    let current: number[] = [];
    normalized.forEach((id) => {
      const candidate = [...current, id];
      const overBudget = current.length > 0 &&
        (candidate.length > REPORT_SOURCE_ID_CHUNK_SIZE || buildFilter(candidate).length > REPORT_SOURCE_MAX_FILTER_LENGTH);
      if (overBudget) {
        chunks.push(current);
        current = [id];
      } else {
        current = candidate;
      }
    });
    if (current.length > 0) chunks.push(current);
    return chunks;
  }

  private normalizedIds(ids: readonly number[]): readonly number[] {
    const normalized = Array.from(new Set(ids));
    normalized.forEach((id) => {
      if (!Number.isInteger(id) || id <= 0) throw new Error("REPORT_SOURCE_FILTER_INVALID");
    });
    normalized.sort((left, right) => left - right);
    return normalized;
  }

  private readLookupId(row: Record<string, unknown>, field: string): number {
    const lookup = row[field];
    const id = typeof lookup === "object" && lookup !== null
      ? (lookup as { Id?: unknown }).Id
      : row[`${field}Id`];
    if (!Number.isInteger(id) || (id as number) <= 0) {
      throw new Error("REPORT_SOURCE_RELATION_UNATTRIBUTED");
    }
    return id as number;
  }

  public async commitReady(
    request: ICommitReportSummaryRequest,
  ): Promise<IReportSummaryRecord> {
    const metricJson = this.serializeEnvelope(request.envelope, "Ready");
    const mergeResult = await this.mergeSummary(
      request.recordId,
      request.etag,
      {
        [REPORT_SUMMARY_FIELDS.metricJson]: metricJson,
        [REPORT_SUMMARY_FIELDS.periodKey]: request.periodKey,
        [REPORT_SUMMARY_FIELDS.buildStatus]: "Ready",
        [REPORT_SUMMARY_FIELDS.buildLeaseUntil]: null,
        [REPORT_SUMMARY_FIELDS.buildOwnerEmail]: null,
      },
      request.signal,
    );
    if (mergeResult === "conflict") {
      throw new Error("ETAG_CONFLICT");
    }

    const stored = await this.requireSummary(
      request.cacheKey,
      request.signal,
    );
    if (
      stored.id !== request.recordId ||
      stored.etag === request.etag ||
      stored.cacheKey !== request.cacheKey ||
      stored.periodKey !== request.periodKey ||
      stored.buildStatus !== "Ready" ||
      stored.buildLeaseUntil !== undefined ||
      stored.buildOwnerEmail !== undefined ||
      JSON.stringify(stored.envelope) !== metricJson
    ) {
      throw new Error("REPORT_SUMMARY_RELOAD_INVALID");
    }
    return stored;
  }

  public async markFailed(
    request: IMarkReportFailedRequest,
  ): Promise<void> {
    try {
      await this.mergeSummary(request.id, request.etag, {
        [REPORT_SUMMARY_FIELDS.buildStatus]: "Failed",
        [REPORT_SUMMARY_FIELDS.buildLeaseUntil]: null,
        [REPORT_SUMMARY_FIELDS.buildOwnerEmail]: null,
      });
    } catch (error) {
      // Cleanup is best-effort; an uncleared lease expires after two minutes.
    }
  }

  private async readPages<T>(
    listTitle: string,
    options: {
      select: string[];
      expand?: string[];
      filter: string;
      orderBy: Array<{ field: string; ascending: boolean }>;
    },
    map: (row: Record<string, unknown>) => T | undefined,
    budget: IReportWorkBudgetPort,
    budgetKind: "tickets" | "related",
    signal?: AbortSignal,
    quality?: ReportSourceQualityPolicy,
    observeCandidate?: (row: Record<string, unknown>) => number,
    shouldLogTrace = false,
  ): Promise<T[]> {
    const startedAt = nowMs();
    let pageCount = 0;
    let rawRowCount = 0;
    budget.assertActive();
    let page = await this.getItems<Record<string, unknown>>(
      listTitle,
      { ...options, top: REPORT_PAGE_SIZE },
      signal,
    );
    budget.assertActive();
    const mapped: T[] = [];
    const visitedNextLinks = new Set<string>();

    while (true) {
      pageCount += 1;
      rawRowCount += page.items.length;
      if (budgetKind === "tickets") {
        budget.consumeTickets(page.items.length);
      } else {
        budget.consumeRelated(page.items.length);
      }
      page.items.forEach((row) => {
        if (observeCandidate) quality?.observeCandidate(observeCandidate(row));
        try {
          const mappedRow = map(row);
          if (mappedRow !== undefined) mapped.push(mappedRow);
        } catch (error) {
          if (!quality || !isReportSourceRowValidationError(error)) throw error;
          if (error.ticketId === undefined) {
            throw new Error("REPORT_SOURCE_RELATION_UNATTRIBUTED");
          }
          quality.quarantine(
            error.ticketId,
            error.reason,
            error.listCode,
            `${error.listCode}:${error.itemId ?? "unknown"}:${error.fieldCode}:${error.reason}`,
            error.toQuarantineViolation(),
          );
        }
      });
      budget.assertActive();
      if (!page.nextLink) {
        break;
      }
      if (visitedNextLinks.has(page.nextLink)) {
        throw new Error("REPORT_SOURCE_CONTINUATION_REPEATED");
      }
      visitedNextLinks.add(page.nextLink);
      budget.assertActive();
      page = await this.getItemsByUrl<Record<string, unknown>>(
        page.nextLink,
        signal,
      );
      budget.assertActive();
    }
    budget.assertActive();
    if (shouldLogTrace) {
      this.logSourceFetchTrace({
        listTitle,
        kind: budgetKind,
        pageCount,
        rawRowCount,
        mappedRowCount: mapped.length,
        top: REPORT_PAGE_SIZE,
        durationMs: Math.round(nowMs() - startedAt),
      });
    }
    return mapped;
  }

  private logSourceFetchTrace(payload: {
    readonly listTitle: string;
    readonly kind: "tickets" | "related";
    readonly pageCount: number;
    readonly rawRowCount: number;
    readonly mappedRowCount: number;
    readonly top: number;
    readonly durationMs: number;
  }): void {
    // eslint-disable-next-line no-console
    console.info("[TSS_REP_SOURCE_FETCH_TRACE]", JSON.stringify({
      timestamp: new Date().toISOString(),
      ...payload,
    }, null, 2));
  }

  private async createSummarySeed(
    request: IAcquireReportLeaseRequest,
    buildOwnerEmail: string,
    leaseUntil: string,
  ): Promise<"created" | "conflict"> {
    const entityType = await this.ensureListItemEntityType(
      REPORT_LISTS.reportSummary,
    );
    const response = await fetchWithRetryAndTimeout(
      this.context.spHttpClient,
      this.buildListItemsEndpoint(REPORT_LISTS.reportSummary),
      "POST",
      {
        headers: {
          Accept: "application/json;odata=verbose",
          "Content-Type": "application/json;odata=verbose",
          "OData-Version": "3.0",
        },
        body: JSON.stringify({
          __metadata: { type: entityType },
          [REPORT_SUMMARY_FIELDS.cacheKey]: request.cacheKey,
          [REPORT_SUMMARY_FIELDS.periodKey]: request.periodKey,
          [REPORT_SUMMARY_FIELDS.metricJson]: JSON.stringify({
            schemaVersion: 1,
            query: request.query,
            result: null,
          }),
          [REPORT_SUMMARY_FIELDS.buildStatus]: "Calculating",
          [REPORT_SUMMARY_FIELDS.buildLeaseUntil]: leaseUntil,
          [REPORT_SUMMARY_FIELDS.buildOwnerEmail]: buildOwnerEmail,
        }),
      },
      undefined,
      request.signal,
    );
    if (response.status === 409) return "conflict";
    if (!response.ok) {
      throw new Error(`REPORT_SUMMARY_WRITE_FAILED:${response.status}`);
    }
    return "created";
  }

  private async mergeSummary(
    itemId: number,
    etag: string,
    patch: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<"updated" | "conflict"> {
    const entityType = await this.ensureListItemEntityType(
      REPORT_LISTS.reportSummary,
    );
    this.throwIfAborted(signal);
    const response = await fetchWithRetryAndTimeout(
      this.context.spHttpClient,
      this.buildListItemEndpoint(REPORT_LISTS.reportSummary, itemId),
      "POST",
      {
        headers: {
          Accept: "application/json;odata=verbose",
          "Content-Type": "application/json;odata=verbose",
          "OData-Version": "3.0",
          "IF-MATCH": etag,
          "X-HTTP-Method": "MERGE",
        },
        body: JSON.stringify({
          __metadata: { type: entityType },
          ...patch,
        }),
      },
      undefined,
      signal,
    );
    if (response.status === 412) return "conflict";
    if (!response.ok) {
      throw new Error(`REPORT_SUMMARY_WRITE_FAILED:${response.status}`);
    }
    return "updated";
  }

  private throwIfAborted(signal?: AbortSignal): void {
    if (!signal?.aborted) return;
    const error = new Error("Aborted");
    error.name = "AbortError";
    throw error;
  }

  private async requireSummary(
    cacheKey: string,
    signal?: AbortSignal,
  ): Promise<IReportSummaryRecord> {
    const record = await this.findSummary(cacheKey, signal);
    if (!record) {
      throw new Error("REPORT_SUMMARY_RELOAD_FAILED");
    }
    return record;
  }

  private serializeEnvelope(
    envelope: IReportSummaryEnvelope,
    buildStatus: ReportBuildStatus,
  ): string {
    let serialized: string;
    try {
      serialized = JSON.stringify(envelope);
    } catch (error) {
      throw new Error("CACHE_INVALID");
    }
    const result = this.serializer.deserialize(serialized, {
      expectedQuery: envelope.query,
      buildStatus,
    });
    if (result.ok === false) {
      throw new Error(result.code);
    }
    return JSON.stringify(result.value);
  }

  private assertSourceRequest(
    request: ILoadReportSourceRequest,
  ): void {
    const from = this.assertInstant(
      request.fromInclusiveUtc,
      "fromInclusiveUtc",
    );
    const to = this.assertInstant(
      request.toExclusiveUtc,
      "toExclusiveUtc",
    );
    const buildStartedAt = this.assertInstant(
      request.buildStartedAtUtc,
      "buildStartedAtUtc",
    );
    if (from >= to || to > buildStartedAt) {
      throw new Error("REPORT_SOURCE_REQUEST_INVALID");
    }
  }

  private assertInstant(value: string, field: string): number {
    const time = Date.parse(value);
    if (
      !Number.isFinite(time) ||
      new Date(time).toISOString() !== value
    ) {
      throw new Error(`REPORT_SOURCE_${field.toUpperCase()}_INVALID`);
    }
    return time;
  }

  private quarantineDuplicateTicketSla(
    rows: ReadonlyArray<{ readonly ticketId: number }>,
    quality: ReportSourceQualityPolicy,
  ): void {
    const ticketIds = new Set<number>();
    rows.forEach((row) => {
      if (ticketIds.has(row.ticketId)) {
        quality.quarantine(row.ticketId, "DUPLICATE_RELATION", REPORT_LISTS.ticketSla);
      }
      ticketIds.add(row.ticketId);
    });
  }

  private requireRawTicketId(value: unknown): number {
    if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
      throw new Error("REPORT_SOURCE_RELATION_UNATTRIBUTED");
    }
    return value;
  }

  private escapeODataText(value: string): string {
    return value.replace(/'/g, "''");
  }
}

export default SharePointReportRepository;
