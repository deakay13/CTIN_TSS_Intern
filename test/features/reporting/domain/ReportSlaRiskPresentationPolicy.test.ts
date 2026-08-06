import type { IReportSlaRiskRow } from "../../../../src/features/reporting/domain/models/ReportDetailModels";
import ReportSlaRiskPresentationPolicy from "../../../../src/features/reporting/domain/policies/ReportSlaRiskPresentationPolicy";

describe("ReportSlaRiskPresentationPolicy", () => {
  const policy = new ReportSlaRiskPresentationPolicy();

  const row = (overrides: Partial<IReportSlaRiskRow> = {}): IReportSlaRiskRow => ({
    ticketId: 1,
    ticketCode: "TKT-0001",
    status: "In Progress",
    severityCode: "Medium",
    customerCode: "CUS-A",
    projectCode: "PRJ-A",
    assigneeEmail: "engineer@ctin.vn",
    slaStatus: "At Risk",
    ...overrides,
  });

  it("counts independent SLA, severity and assignment indicators", () => {
    expect(policy.summarize([
      row({ ticketId: 1, slaStatus: "Breached", severityCode: "Critical", assigneeEmail: undefined }),
      row({ ticketId: 2, slaStatus: "At Risk", severityCode: "Critical", assigneeEmail: "   " }),
      row({ ticketId: 3, slaStatus: "At Risk", severityCode: "High", assigneeEmail: "owner@ctin.vn" }),
    ])).toEqual({ breached: 1, atRisk: 2, critical: 2, unassigned: 2 });
  });

  it.each([
    [undefined, true],
    ["", true],
    ["   ", true],
    ["owner@ctin.vn", false],
  ])("recognizes assignment state for %p", (assigneeEmail, expected) => {
    expect(policy.isUnassigned(row({ assigneeEmail }))).toBe(expected);
  });

  it("uses the approved neutral guidance precedence", () => {
    expect(policy.guidance(row({ assigneeEmail: " ", slaStatus: "Breached", severityCode: "Critical" }))).toBe("Cần phân công");
    expect(policy.guidance(row({ slaStatus: "Breached", severityCode: "Critical" }))).toBe("Kiểm tra xử lý và cân nhắc chuyển cấp");
    expect(policy.guidance(row({ slaStatus: "At Risk", severityCode: "Medium" }))).toBe("Ưu tiên kiểm tra tiến độ");
  });
});
