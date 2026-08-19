import { ProjectDataImportService } from "@features/supportImport/services/ProjectDataImportService";
import type { IProjectDataImportRepository } from "@features/supportImport/repositories/ProjectDataImportRepository";
import type { IParsedProjectRecord } from "@features/supportImport/services/ProjectDataParser";

const record = (sourceRow: number, projectCode: string): IParsedProjectRecord => ({
  sourceRow, id: String(sourceRow), projectCode, projectName: "Dự án", po: "PO-01", deviceName: "Router", partNumber: "PN-01",
  serialNumber: `SN-${sourceRow}`, customer: "KH-01", startDate: "2021-05-15", endDate: "2023-06-15", supplier: "Cisco",
  startDateSup: "", endDateSup: "", customerWarning: "Cảnh báo KH", vendorWarning: "Cảnh báo Vendor", snWarranty: "",
});

function createRepository(): jest.Mocked<IProjectDataImportRepository> {
  return {
    findOrCreateCustomer: jest.fn().mockResolvedValue({ id: 1, conflicts: [] }),
    findOrCreateVendor: jest.fn().mockResolvedValue({ id: 2, conflicts: [] }),
    findOrCreateProjectPo: jest.fn().mockResolvedValue({ id: 3, conflicts: [] }),
    findOrCreateDevice: jest.fn().mockResolvedValue({ id: 4, conflicts: [] }),
    upsertProject: jest.fn().mockResolvedValue([]),
  };
}

describe("ProjectDataImportService", () => {
  it("imports valid rows in dependency order and returns row outcomes", async () => {
    const repository = createRepository();
    const service = new ProjectDataImportService({} as any, "https://example.test", repository);
    const consoleInfo = jest.spyOn(console, "info").mockImplementation(() => undefined);

    const result = await service.importData([record(2, "PRJ-01")], jest.fn());

    expect(repository.findOrCreateCustomer).toHaveBeenCalledWith("KH-01");
    expect(repository.findOrCreateVendor).toHaveBeenCalledWith("Cisco");
    expect(repository.findOrCreateProjectPo).toHaveBeenCalledWith("PO-01");
    expect(repository.findOrCreateDevice).toHaveBeenCalledWith(expect.objectContaining({ serialNumber: "SN-2" }), 2);
    expect(repository.upsertProject).toHaveBeenCalledWith(expect.objectContaining({ projectCode: "PRJ-01" }), { customerId: 1, vendorId: 2, poId: 3, deviceId: 4, supStartDate: "", supEndDate: "" });
    expect(result).toEqual({ importedRows: 1, failedRows: [], conflicts: [] });
    expect(consoleInfo).toHaveBeenCalledWith(expect.stringContaining('"stage":"project"'));
    consoleInfo.mockRestore();
  });

  it("continues after invalid or failing rows", async () => {
    const repository = createRepository();
    repository.upsertProject.mockRejectedValueOnce(new Error("SharePoint lỗi"));
    const invalid = { ...record(3, ""), projectName: "" };
    const service = new ProjectDataImportService({} as any, "https://example.test", repository);
    const consoleInfo = jest.spyOn(console, "info").mockImplementation(() => undefined);
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);

    const result = await service.importData([record(2, "PRJ-01"), invalid, record(4, "PRJ-02")], jest.fn());

    expect(repository.upsertProject).toHaveBeenCalledTimes(2);
    expect(result.importedRows).toBe(1);
    expect(result.failedRows).toEqual([
      expect.objectContaining({ sourceRow: 2, message: "SharePoint lỗi" }),
      expect.objectContaining({ sourceRow: 3, message: expect.stringContaining("Tên dự án") }),
    ]);
    expect(consoleError).toHaveBeenCalledWith(expect.stringContaining('"stage":"project"'));
    expect(consoleError).toHaveBeenCalledWith(expect.stringContaining('"sourceRow":2'));
    consoleInfo.mockRestore();
    consoleError.mockRestore();
  });

  it("imports a row without PO without creating or assigning a PO", async () => {
    const repository = createRepository();
    const service = new ProjectDataImportService({} as any, "https://example.test", repository);
    const consoleInfo = jest.spyOn(console, "info").mockImplementation(() => undefined);

    const result = await service.importData([{ ...record(2, "PRJ-01"), po: "" }], jest.fn());

    expect(repository.findOrCreateProjectPo).not.toHaveBeenCalled();
    expect(repository.upsertProject).toHaveBeenCalledWith(expect.objectContaining({ projectCode: "PRJ-01" }), { customerId: 1, vendorId: 2, deviceId: 4, supStartDate: "", supEndDate: "" });
    expect(result).toEqual({ importedRows: 1, failedRows: [], conflicts: [] });
    consoleInfo.mockRestore();
  });

});
