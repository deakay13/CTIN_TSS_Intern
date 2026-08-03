export interface IReportMetrics {
  readonly new: number;
  readonly open: number;
  readonly inProgress: number;
  readonly waiting: number;
  readonly resolved: number;
  readonly closed: number;
  readonly critical: number;
  readonly unassigned: number;
  readonly atRisk: number;
  readonly breached: number;
}
