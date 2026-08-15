import type {
  IReportSlaEventFact,
  IReportStatusActivityFact,
  IReportTicketFact,
  IReportTicketSlaFact,
} from "../../domain/models/ReportFacts";
import type { IResolvedReportFilter } from "../../domain/models/ReportFilterOptions";
import type { IReportQuery } from "../../domain/models/ReportQuery";
import type { IReportDataScopeQuery } from "../../domain/policies/ReportDataScopeQueryPolicy";
import type {
  IReportSummaryEnvelope,
  IReportSummaryRecord,
} from "../../domain/models/ReportSummary";
import type {
  IReportDataQuality,
  IReportQuarantineEvidence,
} from "../../domain/models/ReportDataQuality";

export interface IAcquireReportLeaseRequest {
  readonly cacheKey: string;
  readonly periodKey: string;
  readonly query: IReportQuery;
  readonly buildOwnerEmail: string;
  readonly buildStartedAtUtc: string;
  readonly signal?: AbortSignal;
}

export type IAcquireReportLeaseResult =
  | {
    readonly acquired: true;
    readonly record: IReportSummaryRecord;
  }
  | {
    readonly acquired: false;
    readonly reason: "BUILD_IN_PROGRESS" | "ETAG_CONFLICT";
    readonly record?: IReportSummaryRecord;
  };

export interface IReportWorkBudgetPort {
  consumeTickets(rowCount: number): void;
  consumeRelated(rowCount: number): void;
  assertActive(): void;
}

export interface ILoadReportSourceRequest {
  readonly fromInclusiveUtc: string;
  readonly toExclusiveUtc: string;
  readonly buildStartedAtUtc: string;
  readonly filter: IResolvedReportFilter;
  readonly dataScope: IReportDataScopeQuery;
  readonly budget: IReportWorkBudgetPort;
  readonly signal?: AbortSignal;
  readonly diagnosticTag?: "rep.drilldown";
}

export interface ICommitReportSummaryRequest {
  readonly recordId: number;
  readonly cacheKey: string;
  readonly periodKey: string;
  readonly etag: string;
  readonly envelope: IReportSummaryEnvelope;
  readonly signal?: AbortSignal;
}

export interface IMarkReportFailedRequest {
  readonly id: number;
  readonly etag: string;
  readonly signal?: AbortSignal;
}

export interface IReportSourceData {
  readonly tickets: readonly IReportTicketFact[];
  readonly ticketSla: readonly IReportTicketSlaFact[];
  readonly slaEvents: readonly IReportSlaEventFact[];
  readonly statusActivities: readonly IReportStatusActivityFact[];
  readonly dataQuality: IReportDataQuality;
  /** Internal evidence used by detail services. Never serialize or expose to React. */
  readonly quarantineEvidence: IReportQuarantineEvidence;
}

export interface IReportRepository {
  findSummary(
    cacheKey: string,
    signal?: AbortSignal,
  ): Promise<IReportSummaryRecord | undefined>;
  acquireLease(
    request: IAcquireReportLeaseRequest,
  ): Promise<IAcquireReportLeaseResult>;
  loadSourceData(
    request: ILoadReportSourceRequest,
  ): Promise<IReportSourceData>;
  commitReady(
    request: ICommitReportSummaryRequest,
  ): Promise<IReportSummaryRecord>;
  markFailed(request: IMarkReportFailedRequest): Promise<void>;
}
