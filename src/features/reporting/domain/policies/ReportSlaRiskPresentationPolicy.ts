import type { IReportSlaRiskRow } from "../models/ReportDetailModels";

export interface IReportSlaRiskSummary {
  readonly breached: number;
  readonly atRisk: number;
  readonly critical: number;
  readonly unassigned: number;
}

export class ReportSlaRiskPresentationPolicy {
  public summarize(rows: readonly IReportSlaRiskRow[]): IReportSlaRiskSummary {
    return rows.reduce<IReportSlaRiskSummary>((summary, row) => ({
      breached: summary.breached + (row.slaStatus === "Breached" ? 1 : 0),
      atRisk: summary.atRisk + (row.slaStatus === "At Risk" ? 1 : 0),
      critical: summary.critical + (row.severityCode === "Critical" ? 1 : 0),
      unassigned: summary.unassigned + (this.isUnassigned(row) ? 1 : 0),
    }), { breached: 0, atRisk: 0, critical: 0, unassigned: 0 });
  }

  public isUnassigned(row: IReportSlaRiskRow): boolean {
    return !row.assigneeEmail?.trim();
  }

  public guidance(row: IReportSlaRiskRow): string {
    if (this.isUnassigned(row)) return "Cần phân công";
    if (row.slaStatus === "Breached") return "Kiểm tra xử lý và cân nhắc chuyển cấp";
    if (row.severityCode === "Critical" || row.slaStatus === "At Risk") return "Ưu tiên kiểm tra tiến độ";
    return "Kiểm tra tiến độ trước hạn";
  }
}

export default ReportSlaRiskPresentationPolicy;
