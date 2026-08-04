export type ReportTimeZone = "Asia/Ho_Chi_Minh";

export interface IReportDateRange {
  readonly fromInclusive: string;
  readonly toExclusive: string;
  readonly timeZone: ReportTimeZone;
}

export interface IReportFilter {
  readonly regionKeys: readonly string[];
  readonly customerCodes: readonly string[];
  readonly projectCodes: readonly string[];
  readonly teamKeys: readonly string[];
  readonly assigneeEmails: readonly string[];
  readonly ticketTypeKeys: readonly string[];
  readonly severityKeys: readonly string[];
  readonly statusKeys: readonly string[];
  readonly slaStatusKeys: readonly string[];
}

export interface IReportQuery {
  readonly dateRange: IReportDateRange;
  readonly filter: IReportFilter;
  /** Unknown caller fields are ignored during normalization; authorization scope is internal only. */
  readonly [unknownField: string]: unknown;
}
