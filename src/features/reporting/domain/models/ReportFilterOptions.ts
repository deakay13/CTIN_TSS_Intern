export interface IReportDimensionOption {
  readonly key: string;
  readonly label: string;
}

export interface IReportFilterOptionSnapshot {
  readonly regions: readonly (IReportDimensionOption & { readonly customerIds: readonly number[] })[];
  readonly customers: readonly (IReportDimensionOption & { readonly id: number; readonly regionKey: string })[];
  readonly projects: readonly (IReportDimensionOption & { readonly id: number; readonly customerId: number })[];
  readonly teams: readonly (IReportDimensionOption & { readonly id: number })[];
  readonly assignees: readonly (IReportDimensionOption & { readonly id: number; readonly teamIds: readonly number[] })[];
  readonly ticketTypes: readonly IReportDimensionOption[];
  readonly severities: readonly (IReportDimensionOption & { readonly id: number })[];
  readonly statuses: readonly IReportDimensionOption[];
  readonly slaStatuses: readonly IReportDimensionOption[];
}

export interface IResolvedReportFilter {
  readonly customerIds: readonly number[];
  readonly projectIds: readonly number[];
  readonly teamIds: readonly number[];
  readonly assigneeIds: readonly number[];
  readonly ticketTypes: readonly string[];
  readonly severityIds: readonly number[];
  readonly statuses: readonly string[];
  readonly slaStatuses: readonly string[];
}

export const REPORT_FILTER_OPTION_LOAD_GROUPS = [
  "customerHierarchy",
  "teamHierarchy",
  "ticketTypes",
  "severities",
  "statuses",
  "slaStatuses",
] as const;

export type ReportFilterOptionLoadGroup = typeof REPORT_FILTER_OPTION_LOAD_GROUPS[number];

export interface IReportFilterOptionLoadGroupMap {
  readonly customerHierarchy: Pick<IReportFilterOptionSnapshot, "regions" | "customers" | "projects">;
  readonly teamHierarchy: Pick<IReportFilterOptionSnapshot, "teams" | "assignees">;
  readonly ticketTypes: Pick<IReportFilterOptionSnapshot, "ticketTypes">;
  readonly severities: Pick<IReportFilterOptionSnapshot, "severities">;
  readonly statuses: Pick<IReportFilterOptionSnapshot, "statuses">;
  readonly slaStatuses: Pick<IReportFilterOptionSnapshot, "slaStatuses">;
}

export interface IReportFilterOptionSettledLoad {
  readonly options: Partial<IReportFilterOptionSnapshot>;
  readonly errors: Partial<Readonly<Record<ReportFilterOptionLoadGroup, string>>>;
}

export interface IReportFilterOptionRepository {
  load(signal?: AbortSignal): Promise<IReportFilterOptionSnapshot>;
  loadGroup<TGroup extends ReportFilterOptionLoadGroup>(
    group: TGroup,
    signal?: AbortSignal,
  ): Promise<IReportFilterOptionLoadGroupMap[TGroup]>;
}
