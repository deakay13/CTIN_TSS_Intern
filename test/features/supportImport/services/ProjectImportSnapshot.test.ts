import {
  createProjectImportSnapshot,
  parseProjectImportSnapshot,
  serializeProjectImportSnapshot,
} from "@features/supportImport/services/ProjectImportSnapshot";
import type { IParsedProjectRecord } from "@features/supportImport/services/ProjectDataParser";

const record: IParsedProjectRecord = {
  sourceRow: 2, projectCode: "DA-01", projectName: "Dự án", po: "PO-01", deviceName: "Router",
  partNumber: "PN-01", serialNumber: "SN-01", customer: "CTIN", startDate: "2026-01-01",
  endDate: "2027-01-01", supplier: "Cisco", startDateSup: "2026-01-01", endDateSup: "2027-01-01",
  customerWarning: "30", vendorWarning: "15", snWarranty: "12", updatedDate: "2026-09-05",
};

describe("ProjectImportSnapshot", () => {
  it("preserves held rows separately and copies their data", () => {
    const heldRows = [{ sourceRow: 2, message: "Ngày kết thúc không thống nhất." }];
    const snapshot = createProjectImportSnapshot({ fileName: "input.xlsx", records: [record], heldRows }, new Date("2026-09-07T00:00:00.000Z"));
    expect(parseProjectImportSnapshot(serializeProjectImportSnapshot(snapshot)).heldRows).toEqual(heldRows);
    expect(snapshot.heldRows![0]).not.toBe(heldRows[0]);
  });

  it.each([null, {}, [{ sourceRow: 0, message: "Lỗi" }], [{ sourceRow: 2, message: 1 }],
    [{ sourceRow: 3, message: "Không có dòng nguồn" }], [{ sourceRow: 2, message: "" }],
    [{ sourceRow: 2, message: "Lỗi" }, { sourceRow: 2, message: "Trùng" }]])("rejects invalid held rows: %j", heldRows => {
    const snapshot = createProjectImportSnapshot({ fileName: "input.xlsx", records: [record] }, new Date("2026-09-07T00:00:00.000Z"));
    expect(() => parseProjectImportSnapshot(JSON.stringify({ ...snapshot, heldRows }))).toThrow("cấu trúc phiên bản 1");
  });

  it("roundtrips a version 1 snapshot with records and result", () => {
    const snapshot = createProjectImportSnapshot({
      fileName: "input.xlsx", records: [record],
      result: { importedRows: 1, skippedRows: 0, failedRows: [], conflicts: [] },
    }, new Date("2026-09-05T03:04:05.000Z"));
    expect(parseProjectImportSnapshot(serializeProjectImportSnapshot(snapshot))).toEqual(snapshot);
    expect(snapshot.records[0]).not.toBe(record);
  });

  it("keeps invalid source dates in a failed uploaded row readable", () => {
    const failedRecord = { ...record, startDate: "31/02/2026", updatedDate: "không-phải-ngày" };
    const snapshot = createProjectImportSnapshot({
      fileName: "failed.xlsx", records: [failedRecord], errorMessage: "Dữ liệu nguồn không hợp lệ",
    }, new Date("2026-09-05T03:04:05.000Z"));
    expect(parseProjectImportSnapshot(serializeProjectImportSnapshot(snapshot)).records[0]).toEqual(failedRecord);
  });

  it.each([
    "not-json",
    JSON.stringify({ version: 2, fileName: "x", capturedAt: "2026-09-05T00:00:00Z", records: [] }),
    JSON.stringify({ version: 1, fileName: "x", capturedAt: "bad", records: [] }),
    JSON.stringify({ version: 1, fileName: "x", capturedAt: "2026-02-30T00:00:00.000Z", records: [] }),
    JSON.stringify({ version: 1, fileName: "x", capturedAt: "2026-09-05T00:00:00Z", records: [] }),
    JSON.stringify({ version: 1, fileName: "x", capturedAt: "2026-09-05T00:00:00Z", records: [{}] }),
    JSON.stringify({ version: 1, fileName: "x", capturedAt: "2026-09-05T00:00:00Z", records: [], result: {} }),
  ])("rejects corrupt JSON or schema", content => {
    expect(() => parseProjectImportSnapshot(content)).toThrow("lịch sử import");
  });
});
