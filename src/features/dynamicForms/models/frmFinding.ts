export type FrmFindingSeverity = "warning" | "blocking";

export interface IFrmFinding {
  code: string;
  severity: FrmFindingSeverity;
  message: string;
  fieldCode?: string;
}

export const hasBlockingFindings = (
  findings: readonly IFrmFinding[],
): boolean => findings.some((finding) => finding.severity === "blocking");

