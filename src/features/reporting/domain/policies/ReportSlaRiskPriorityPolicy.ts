export interface IReportSlaRiskPriorityRow {
  readonly ticketId: number;
  readonly projectCode: string;
  readonly severityLevel: number;
  readonly remainingMinutes?: number;
}

export class ReportSlaRiskPriorityPolicy {
  public remainingMinutes(resolutionDueAt: string | undefined, asOfUtc: string): number | undefined {
    if (resolutionDueAt === undefined) return undefined;
    return Math.max(0, Math.trunc((Date.parse(resolutionDueAt) - Date.parse(asOfUtc)) / 60000));
  }

  public compare(left: IReportSlaRiskPriorityRow, right: IReportSlaRiskPriorityRow): number {
    const remaining = this.compareOptionalNumber(left.remainingMinutes, right.remainingMinutes);
    if (remaining !== 0) return remaining;
    const severity = left.severityLevel - right.severityLevel;
    if (severity !== 0) return severity;
    const project = this.compareCodePoints(left.projectCode, right.projectCode);
    return project !== 0 ? project : left.ticketId - right.ticketId;
  }

  private compareOptionalNumber(left: number | undefined, right: number | undefined): number {
    if (left === undefined) return right === undefined ? 0 : 1;
    if (right === undefined) return -1;
    return left - right;
  }

  private compareCodePoints(left: string, right: string): number {
    return left < right ? -1 : left > right ? 1 : 0;
  }
}

export default ReportSlaRiskPriorityPolicy;
