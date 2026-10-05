import type { ReportSlaStatus, ReportTicketStatus } from "./ReportFacts";
import type { IResolvedReportFilter } from "./ReportFilterOptions";
import type { IReportMetrics } from "./ReportMetrics";
import type { IReportQuery } from "./ReportQuery";
import type { IReportDataScopeQuery } from "../policies/ReportDataScopeQueryPolicy";
import type { IReportDataQuality } from "./ReportDataQuality";

export type ReportMetricKey = keyof IReportMetrics;

export type ReportDrilldownPopulation =
  | { readonly kind: "Metric"; readonly metric: ReportMetricKey }
  | { readonly kind: "WorkloadEngineer"; readonly assigneeEmail: string; readonly assigneeName?: string }
  | { readonly kind: "CustomerProject"; readonly customerCode?: string; readonly projectCode?: string; readonly isOutOfScope?: boolean };

export interface IReportPageRequest {
  readonly pageSize: number;
  readonly nextLink?: string;
}

export interface IReportPage<T> {
  readonly rows: readonly T[];
  readonly nextLink?: string;
  readonly dataQuality: IReportDataQuality;
}

export interface IReportCountedPage<T> extends IReportPage<T> {
  readonly totalItems?: number;
}

export interface IReportDrilldownRow {
  readonly ticketId: number;
  readonly ticketCode: string;
  readonly status: ReportTicketStatus;
  readonly severityCode: string;
  readonly severityLevelName?: string;
  readonly customerCode?: string;
  readonly customerName?: string;
  readonly projectCode?: string;
  readonly projectName?: string;
  readonly serialNumber?: string;
  readonly scopeResolutionState?: "Matched" | "NeedsReview" | "OutOfScope" | "Corrected";
  readonly assigneeEmail?: string;
  readonly slaStatus?: ReportSlaStatus;
  readonly ticketType?: string;
}

export interface IReportSlaRiskRow extends IReportDrilldownRow {
  readonly slaStatus: "At Risk" | "Breached";
  readonly resolutionDueAt?: string;
  readonly remainingMinutes?: number;
}

export interface IReportTicketSlaDetail {
  readonly ticketSlaId: number;
  readonly ticketId: number;
  readonly slaStatus: ReportSlaStatus;
  readonly responseMinutesActual?: number;
  readonly resolutionMinutesActual?: number;
  readonly responseDueAt?: string;
  readonly resolutionDueAt?: string;
}

export interface IReportWorklogRecord {
  readonly ticketId: number;
  readonly durationMinutes?: number;
  /** Activity fields are optional for backwards-compatible mapper fixtures; SharePoint rows supply them. */
  readonly id?: number;
  readonly activityType?: "Worklog" | "WorklogCorrection";
  readonly occurredAt?: string;
  readonly correctionOfActivityId?: number;
}

export type ReportSlaTimelineEventType = "WARN" | "BREACH" | "PAUSE" | "RESUME";

export interface IReportSlaTimelineEventRecord {
  readonly id: number;
  readonly ticketId: number;
  readonly ticketSlaId: number;
  readonly eventType: ReportSlaTimelineEventType;
  readonly occurredAt: string;
}

export interface IReportTicketSlaReference {
  readonly ticketSlaId: number;
  readonly ticketId: number;
  readonly slaDefinitionId: number;
  readonly policyRevisionLabel?: string;
  readonly startedAt: string;
}

export interface IReportSlaDefinitionVersion {
  readonly slaDefinitionId: number;
  readonly slaCode: string;
  readonly currentRevisionLabel: string;
  readonly severityKey: string;
}

export interface IReportEscalationRecord {
  readonly id: number;
  readonly ticketId: number;
  readonly ticketSlaId: number;
  readonly occurredAt: string;
}

export interface IReportSlaTimelineSourceData {
  readonly events: readonly IReportSlaTimelineEventRecord[];
  readonly ticketSla: readonly IReportTicketSlaReference[];
  readonly slaDefinitions: readonly IReportSlaDefinitionVersion[];
  readonly escalations: readonly IReportEscalationRecord[];
}

export type ReportDurationValue =
  | { readonly kind: "minutes"; readonly value: number }
  | { readonly kind: "unavailable" };

export type ReportCountValue =
  | { readonly kind: "count"; readonly value: number }
  | { readonly kind: "unavailable" };

export interface IReportWorkloadRow {
  readonly groupKind: "SupportTeam" | "Engineer";
  readonly groupKey: string;
  readonly groupLabel: string;
  readonly assigned: number;
  readonly inProgress: number;
  readonly waiting: number;
  readonly resolved?: number;
  readonly overdue: ReportCountValue;
  readonly closed: number;
  readonly worklogDuration: ReportDurationValue;
}

export interface IReportDimensionCount {
  readonly key: string;
  readonly count: number;
}

export interface IReportCustomerProjectMetrics {
  readonly grain: "Customer" | "Project" | "CustomerProject";
  readonly customerCode?: string;
  readonly customerName?: string;
  readonly projectCode?: string;
  readonly projectName?: string;
  readonly isOutOfScope?: boolean;
  readonly ticketVolume: number;
  readonly slaMetCount: number;
  readonly slaBreachedCount: number;
  readonly slaNotConfiguredCount: number;
  readonly responseTimeMinutes?: number;
  readonly resolutionTimeMinutes?: number;
  readonly topTicketTypes: readonly IReportDimensionCount[];
  readonly topRootCauses: readonly IReportDimensionCount[];
}

export interface IReportSlaTimelineEventMetric {
  readonly eventCount: number;
  readonly affectedTicketSlaCount: number;
  readonly rate: number | null;
  readonly availability: "available" | "unavailable";
}

export interface IReportSlaTimelineMetrics {
  readonly day: string;
  readonly bucketStartUtc: string;
  readonly bucketEndUtc: string;
  readonly severityKey: string;
  readonly slaDefinitionKey: string;
  readonly eligibleTicketSlaCount: number;
  readonly warning: IReportSlaTimelineEventMetric;
  readonly breach: IReportSlaTimelineEventMetric;
  readonly pause: IReportSlaTimelineEventMetric;
  readonly resume: IReportSlaTimelineEventMetric;
  readonly escalation: IReportSlaTimelineEventMetric;
}

export interface IReportDetailContext {
  readonly query: IReportQuery;
  readonly resolvedFilter: IResolvedReportFilter;
  readonly dataScope?: IReportDataScopeQuery;
  readonly signal?: AbortSignal;
}
