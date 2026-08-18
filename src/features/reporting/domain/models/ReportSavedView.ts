import type {
  IReportDateRange,
  IReportFilter,
  IReportQuery,
} from "./ReportQuery";

export const REPORT_TYPES = ["Dashboard", "Workload", "Customer", "SLA", "SlaRisk"] as const;

export type ReportType = typeof REPORT_TYPES[number];

export interface IReportSavedFilterEnvelope {
  readonly schemaVersion: 1;
  readonly dateRange: IReportDateRange;
  readonly filter: IReportFilter;
}

export interface IReportSavedView {
  readonly id: number;
  readonly etag: string;
  readonly viewName: string;
  readonly ownerEmail: string;
  readonly reportType: ReportType;
  readonly filterJson: string;
  readonly sharedScope?: string;
}

export interface IReportSavedViewShareOption {
  readonly key: string;
  readonly text: string;
}

export interface IReportSavedViewAccess {
  readonly principalEmail: string;
  readonly canShare: boolean;
  readonly visibleSharedScopes: readonly string[];
  readonly sharedScopeOptions?: readonly IReportSavedViewShareOption[];
}

export interface IReportSavedViewDraft {
  readonly viewName: string;
  readonly reportType: ReportType;
  readonly query: IReportQuery;
  readonly sharedScope?: string;
}
