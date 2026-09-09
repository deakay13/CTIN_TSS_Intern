import { ProjectImportHistoryService } from "@features/supportImport/services/ProjectImportHistoryService";
import type { IParsedProjectRecord } from "@features/supportImport/services/ProjectDataParser";

const record: IParsedProjectRecord = {
  sourceRow: 2, projectCode: "DA-01", projectName: "Dự án", po: "", deviceName: "Router", partNumber: "PN",
  serialNumber: "SN", customer: "CTIN", startDate: "", endDate: "", supplier: "", startDateSup: "",
  endDateSup: "", customerWarning: "", vendorWarning: "", snWarranty: "", updatedDate: "2026-09-05",
};

describe("ProjectImportHistoryService", () => {
  it("stores held rows with the full source without counting them as runtime failures", async () => {
    const logBatch = jest.fn().mockResolvedValue(undefined);
    const service = new ProjectImportHistoryService({ logBatch }, { list: jest.fn(), read: jest.fn() });
    const heldRows = [{ sourceRow: 2, message: "Ngày kết thúc không thống nhất." }];
    const result = { importedRows: 1, skippedRows: 0, failedRows: [], conflicts: [] };
    await service.save({ fileName: "partial.xlsx", records: [record, { ...record, sourceRow: 3 }], heldRows, result });
    const [entry, attachments] = logBatch.mock.calls[0];
    expect(entry).toMatchObject({ totalRows: 2, newRows: 1, failedRows: 0, skippedRows: 0, status: "Completed", errorSummary: expect.stringContaining("Tạm giữ 1 dòng") });
    expect(JSON.parse(attachments[0].content).heldRows).toEqual(heldRows);
  });

  it("saves JSON and issues CSV using one capture time while preserving log counters", async () => {
    const logBatch = jest.fn().mockResolvedValue(undefined);
    const historyRepository = { list: jest.fn(), read: jest.fn() };
    const now = new Date("2026-09-05T10:11:12.000Z");
    const service = new ProjectImportHistoryService({ logBatch }, historyRepository, () => now);
    const result = {
      importedRows: 1, skippedRows: 2,
      failedRows: [{ sourceRow: 2, message: "Lỗi" }],
      conflicts: [{ sourceRow: 2, entity: "Device", field: "Name", existingValue: "A", importValue: "B" }],
    };

    await service.save({ fileName: "input.xlsx", records: [record], currentUser: { email: "tester@example.test", displayName: "Tester" }, result });

    const [entry, attachments] = logBatch.mock.calls[0];
    expect(entry).toMatchObject({ importedAt: now, totalRows: 1, newRows: 1, skippedRows: 2, failedRows: 1, conflictRows: 1, status: "PartiallyFailed" });
    expect(attachments).toEqual(expect.arrayContaining([
      expect.objectContaining({ fileName: "du-lieu-nhap-v1.json", mimeType: "application/json" }),
      expect.objectContaining({ fileName: "chi-tiet-loi.csv", mimeType: "text/csv" }),
    ]));
    expect(JSON.parse(attachments[0].content)).toMatchObject({ capturedAt: now.toISOString(), records: [record], result });
  });

  it("stores failed attempts and propagates repository failures", async () => {
    const logBatch = jest.fn().mockRejectedValue(new Error("upload failed"));
    const service = new ProjectImportHistoryService({ logBatch }, { list: jest.fn(), read: jest.fn() }, () => new Date("2026-09-05T00:00:00Z"));
    await expect(service.save({ fileName: "input.xlsx", records: [record], errorMessage: "Import failed" })).rejects.toThrow("upload failed");
    expect(logBatch.mock.calls[0][0]).toMatchObject({ status: "Failed", errorSummary: "Import failed", totalRows: 1 });
    expect(logBatch.mock.calls[0][1]).toHaveLength(1);
  });

  it("delegates list and read exactly to the history repository", async () => {
    const page = { items: [] };
    const historyRepository = { list: jest.fn().mockResolvedValue(page), read: jest.fn().mockResolvedValue(null) };
    const service = new ProjectImportHistoryService({ logBatch: jest.fn() }, historyRepository);
    await expect(service.list("next")).resolves.toBe(page);
    await expect(service.read(9)).resolves.toBeNull();
    expect(historyRepository.list).toHaveBeenCalledWith("next");
    expect(historyRepository.read).toHaveBeenCalledWith(9);
  });
});
