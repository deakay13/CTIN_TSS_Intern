import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";
import ListRepository from "@core/repositories/ListRepository";

import {
  REPORT_ACTIVITY_FIELDS,
  REPORT_LISTS,
  REPORT_LEASE_MS,
  REPORT_PAGE_SIZE,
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

const TICKET_SELECT = [
  REPORT_TICKET_FIELDS.id,
  REPORT_TICKET_FIELDS.ticketCode,
  REPORT_TICKET_FIELDS.status,
  `${REPORT_TICKET_FIELDS.customer}/Id`,
  `${REPORT_TICKET_FIELDS.project}/Id`,
  `${REPORT_TICKET_FIELDS.assignedTeam}/Id`,
  REPORT_TICKET_FIELDS.ticketType,
  REPORT_TICKET_FIELDS.created,
  REPORT_TICKET_FIELDS.resolvedAt,
  REPORT_TICKET_FIELDS.closedAt,
  `${REPORT_TICKET_FIELDS.severity}/Id`,
  `${REPORT_TICKET_FIELDS.severity}/SeverityCode`,
  `${REPORT_TICKET_FIELDS.primaryAssignee}/Id`,
  `${REPORT_TICKET_FIELDS.primaryAssignee}/EMail`,
  `${REPORT_TICKET_FIELDS.author}/EMail`,
];

const TICKET_SLA_SELECT = [
  REPORT_TICKET_SLA_FIELDS.id,
  `${REPORT_TICKET_SLA_FIELDS.ticketId}/Id`,
  `${REPORT_TICKET_SLA_FIELDS.ticketId}/TicketCode`,
  REPORT_TICKET_SLA_FIELDS.slaStatus,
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
    console.log(
      "[TSS_REPORT_DASHBOARD_SUMMARY_FETCH]",
      JSON.stringify({
        cacheKey,
        itemCount: result.items.length,
        items: result.items,
      }, null, 2),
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

    const tickets = await this.readPages(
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
        filter: this.filterQueryBuilder.ticket(
          request.filter,
          request.toExclusiveUtc,
          request.dataScope,
        ),
        orderBy: [
          { field: REPORT_TICKET_FIELDS.created, ascending: true },
          { field: REPORT_TICKET_FIELDS.id, ascending: true },
        ],
      },
      (row) => {
        try {
          return this.mapper.mapTicket(row);
        } catch (error) {
          console.error(
            "[TSS_REPORT_TICKET_ROW_MAP_ERROR]",
            JSON.stringify({
              error: error instanceof Error ? error.message : String(error),
              row,
            }, null, 2),
          );
          throw error;
        }
      },
      request.budget,
      "tickets",
      request.signal,
    );

    const ticketSla = await this.readPages(
      REPORT_LISTS.ticketSla,
      {
        select: TICKET_SLA_SELECT,
        expand: [REPORT_TICKET_SLA_FIELDS.ticketId],
        filter: this.filterQueryBuilder.ticketSla(request.filter) ??
          `${REPORT_TICKET_SLA_FIELDS.id} gt 0`,
        orderBy: [
          { field: REPORT_TICKET_SLA_FIELDS.id, ascending: true },
        ],
      },
      (row) => this.mapper.mapTicketSla(row),
      request.budget,
      "related",
      request.signal,
    );
    const ticketIds = new Set(tickets.map((ticket) => ticket.id));
    const effectiveTicketIds = request.filter.slaStatuses.length === 0
      ? ticketIds
      : new Set(
        ticketSla
          .filter((row) => ticketIds.has(row.ticketId))
          .map((row) => row.ticketId),
      );
    const effectiveTicketSla = ticketSla.filter(
      (row) => effectiveTicketIds.has(row.ticketId),
    );
    this.assertOneTicketSlaPerTicket(effectiveTicketSla);

    const slaEvents = await this.readPages(
      REPORT_LISTS.ticketSlaEvents,
      {
        select: SLA_EVENT_SELECT,
        expand: [
          REPORT_SLA_EVENT_FIELDS.ticketId,
          REPORT_SLA_EVENT_FIELDS.ticketSlaId,
        ],
        filter: `${REPORT_SLA_EVENT_FIELDS.occurredAt} lt '${request.buildStartedAtUtc}'`,
        orderBy: [
          {
            field: REPORT_SLA_EVENT_FIELDS.occurredAt,
            ascending: true,
          },
          { field: REPORT_SLA_EVENT_FIELDS.id, ascending: true },
        ],
      },
      (row) => this.mapper.mapSlaEvent(row),
      request.budget,
      "related",
      request.signal,
    );

    const statusActivities = await this.readPages(
      REPORT_LISTS.ticketActivities,
      {
        select: ACTIVITY_SELECT,
        expand: [REPORT_ACTIVITY_FIELDS.ticketId],
        filter:
          `${REPORT_ACTIVITY_FIELDS.occurredAt} ge '${request.fromInclusiveUtc}' ` +
          `and ${REPORT_ACTIVITY_FIELDS.occurredAt} le '${request.buildStartedAtUtc}' ` +
          `and ${REPORT_ACTIVITY_FIELDS.activityType} eq 'Status'`,
        orderBy: [
          {
            field: REPORT_ACTIVITY_FIELDS.occurredAt,
            ascending: true,
          },
          { field: REPORT_ACTIVITY_FIELDS.id, ascending: true },
        ],
      },
      (row) => this.mapper.mapStatusActivity(row),
      request.budget,
      "related",
      request.signal,
    );

    return {
      tickets: tickets.filter((row) => effectiveTicketIds.has(row.id)),
      ticketSla: effectiveTicketSla,
      slaEvents: slaEvents.filter((row) => effectiveTicketIds.has(row.ticketId)),
      statusActivities: statusActivities.filter(
        (row) => effectiveTicketIds.has(row.ticketId),
      ),
    };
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
    map: (row: Record<string, unknown>) => T,
    budget: IReportWorkBudgetPort,
    budgetKind: "tickets" | "related",
    signal?: AbortSignal,
  ): Promise<T[]> {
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
      if (budgetKind === "tickets") {
        budget.consumeTickets(page.items.length);
      } else {
        budget.consumeRelated(page.items.length);
      }
      const mappedPage = page.items.map(map);
      mapped.push(...mappedPage);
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
    return mapped;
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

  private assertOneTicketSlaPerTicket(
    rows: ReadonlyArray<{ readonly ticketId: number }>,
  ): void {
    const ticketIds = new Set<number>();
    rows.forEach((row) => {
      if (ticketIds.has(row.ticketId)) {
        throw new Error("REPORT_TICKET_SLA_DUPLICATE");
      }
      ticketIds.add(row.ticketId);
    });
  }

  private escapeODataText(value: string): string {
    return value.replace(/'/g, "''");
  }
}

export default SharePointReportRepository;
