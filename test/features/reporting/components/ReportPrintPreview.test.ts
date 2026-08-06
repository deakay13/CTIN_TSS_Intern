import type { IReportPrintPayload } from "../../../../src/features/reporting/domain/models/ReportExport";
import { getReportPrintFilters } from "../../../../src/features/reporting/components/phase3/ReportPrintPreview";
import { query } from "../helpers/reportPhase3Fixtures";

const payload: IReportPrintPayload = {
  dataset: { columns: [], rows: [] },
  generatedAtIso: "2026-08-01T10:00:00.000Z",
  query: { ...query, filter: { ...query.filter, customerCodes: ["CUS-A"], statusKeys: ["Open"] } },
  reportType: "Dashboard",
  rowCount: 0,
};

describe("ReportPrintPreview", () => {
  it("uses filter option labels and retains zero-row metadata input", () => {
    expect(getReportPrintFilters(payload, {
      assignees: [], customers: [{ id: 1, key: "CUS-A", label: "Khách hàng A", regionKey: "R1" }],
      projects: [], regions: [], severities: [], slaStatuses: [], statuses: [{ key: "Open", label: "Đang mở" }],
      teams: [], ticketTypes: [],
    })).toEqual([
      { label: "Khách hàng", value: "Khách hàng A" },
      { label: "Trạng thái", value: "Đang mở" },
    ]);
  });
});
