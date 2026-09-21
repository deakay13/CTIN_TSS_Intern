import { ProjectDataImportService } from "@features/supportImport/services/ProjectDataImportService";
import type { IProjectDataImportRepository } from "@features/supportImport/repositories/ProjectDataImportRepository";
import type { IParsedProjectRecord } from "@features/supportImport/services/ProjectDataParser";
import { PROJECT_IMPORT_UNKNOWN_VENDOR_CODE } from "@features/supportImport/constants";

const record = (sourceRow: number, projectCode: string): IParsedProjectRecord => ({
  sourceRow, projectCode, projectName: "Dự án", po: "PO-01", deviceName: "Router", partNumber: "PN-01",
  serialNumber: `SN-${sourceRow}`, customer: "KH-01", startDate: "2021-05-15", endDate: "2023-06-15", supplier: "Cisco",
  startDateSup: "", endDateSup: "", customerWarning: "Cảnh báo KH", vendorWarning: "Cảnh báo Vendor", snWarranty: "",
});

function createRepository(): jest.Mocked<IProjectDataImportRepository> {
  return {
    findOrCreateCustomer: jest.fn().mockResolvedValue({ id: 1, conflicts: [], created: true }),
    findOrCreateVendor: jest.fn().mockImplementation((code: string) => Promise.resolve({
      id: code === PROJECT_IMPORT_UNKNOWN_VENDOR_CODE ? 35 : 2,
      conflicts: [],
      created: true,
    })),
    findOrCreateProjectPo: jest.fn().mockResolvedValue({ id: 3, conflicts: [], created: true }),
    findOrCreateDevice: jest.fn().mockResolvedValue({ id: 4, conflicts: [], created: true }),
    upsertProject: jest.fn().mockResolvedValue([]),
    getExistingSerialNumbers: jest.fn().mockResolvedValue(new Set<string>()),
  };
}

describe("ProjectDataImportService", () => {
  it("imports valid rows in dependency order and returns row outcomes", async () => {
    const repository = createRepository();
    const service = new ProjectDataImportService({} as any, "https://example.test", repository);
    const consoleInfo = jest.spyOn(console, "info").mockImplementation(() => undefined);

    const result = await service.importData([record(2, "PRJ-01")], jest.fn());

    expect(repository.findOrCreateCustomer).toHaveBeenCalledWith("KH-01");
    expect(repository.findOrCreateVendor).toHaveBeenCalledWith(PROJECT_IMPORT_UNKNOWN_VENDOR_CODE);
    expect(repository.findOrCreateVendor).toHaveBeenCalledWith("Cisco");
    expect(repository.findOrCreateProjectPo).toHaveBeenCalledWith("PO-01");
    expect(repository.findOrCreateDevice).toHaveBeenCalledWith(
      expect.objectContaining({ serialNumber: "SN-2" }),
      { id: 2, unknownId: 35 },
    );
    expect(repository.upsertProject).toHaveBeenCalledWith(expect.objectContaining({ projectCode: "PRJ-01" }), { customerId: 1, poIds: [3], deviceIds: [4] });
    expect(result).toEqual({ importedRows: 1, failedRows: [], conflicts: [], skippedRows: 0 });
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
    expect(result.failedRows).toHaveLength(2);
    expect(result.failedRows).toEqual(expect.arrayContaining([
      expect.objectContaining({ sourceRow: 2, message: "SharePoint lỗi" }),
      expect.objectContaining({ sourceRow: 3, message: expect.stringContaining("Tên dự án") }),
    ]));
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
    expect(repository.upsertProject).toHaveBeenCalledWith(expect.objectContaining({ projectCode: "PRJ-01" }), { customerId: 1, deviceIds: [4] });
    expect(result).toEqual({ importedRows: 1, failedRows: [], conflicts: [], skippedRows: 0 });
    consoleInfo.mockRestore();
  });

  it("imports a row with a blank supplier using the existing UNKNOWN vendor", async () => {
    const repository = createRepository();
    const service = new ProjectDataImportService({} as any, "https://example.test", repository);
    const consoleInfo = jest.spyOn(console, "info").mockImplementation(() => undefined);

    await expect(service.importData([{ ...record(2, "PRJ-01"), supplier: "" }], jest.fn())).resolves.toEqual({
      importedRows: 1,
      failedRows: [],
      conflicts: [],
      skippedRows: 0,
    });

    expect(repository.findOrCreateVendor).toHaveBeenCalledTimes(1);
    expect(repository.findOrCreateVendor).toHaveBeenCalledWith(PROJECT_IMPORT_UNKNOWN_VENDOR_CODE);
    expect(repository.findOrCreateDevice).toHaveBeenCalledWith(
      expect.objectContaining({ supplier: "" }),
      { id: 35, unknownId: 35 },
    );
    consoleInfo.mockRestore();
  });

  it("imports a no-serial license row as a project-only scope", async () => {
    const repository = createRepository();
    const service = new ProjectDataImportService({} as any, "https://example.test", repository);
    const consoleInfo = jest.spyOn(console, "info").mockImplementation(() => undefined);

    const result = await service.importData([{ ...record(2, "PRJ-LICENSE"), serialNumber: "" }], jest.fn());

    expect(repository.findOrCreateVendor).not.toHaveBeenCalled();
    expect(repository.findOrCreateDevice).not.toHaveBeenCalled();
    expect(repository.upsertProject).toHaveBeenCalledWith(
      expect.objectContaining({ projectCode: "PRJ-LICENSE", serialNumber: "" }),
      { customerId: 1, poIds: [3], deviceIds: [] },
    );
    expect(result).toEqual({ importedRows: 1, skippedRows: 0, failedRows: [], conflicts: [] });
    consoleInfo.mockRestore();
  });

  it("does not write description-like serials containing internal whitespace", async () => {
    const repository = createRepository();
    const service = new ProjectDataImportService({} as any, "https://example.test", repository);
    const consoleInfo = jest.spyOn(console, "info").mockImplementation(() => undefined);

    const result = await service.importData([
      { ...record(2, "PRJ-01"), serialNumber: "20 module", projectName: "" },
      record(3, "PRJ-01"),
    ], jest.fn());

    expect(repository.findOrCreateDevice).toHaveBeenCalledTimes(1);
    expect(repository.findOrCreateDevice).toHaveBeenCalledWith(expect.objectContaining({ sourceRow: 3 }), { id: 2, unknownId: 35 });
    expect(result).toEqual({ importedRows: 1, failedRows: [], conflicts: [], skippedRows: 0 });
    consoleInfo.mockRestore();
  });

  it("does not call SharePoint for a batch containing only description-like serials", async () => {
    const repository = createRepository();
    const service = new ProjectDataImportService({} as any, "https://example.test", repository);

    await expect(service.importData([{ ...record(2, "PRJ-01"), serialNumber: "2 module" }], jest.fn()))
      .resolves.toEqual({ importedRows: 0, failedRows: [], conflicts: [], skippedRows: 0 });

    expect(repository.findOrCreateCustomer).not.toHaveBeenCalled();
    expect(repository.findOrCreateVendor).not.toHaveBeenCalled();
    expect(repository.findOrCreateDevice).not.toHaveBeenCalled();
    expect(repository.upsertProject).not.toHaveBeenCalled();
  });

  it("continues processing rows whose device already exists so project associations are preserved", async () => {
    const repository = createRepository();
    repository.getExistingSerialNumbers.mockResolvedValue(new Set(["sn-2"]));
    const service = new ProjectDataImportService({} as any, "https://example.test", repository);
    const consoleInfo = jest.spyOn(console, "info").mockImplementation(() => undefined);

    const result = await service.importData([record(2, "PRJ-01"), record(3, "PRJ-01")], jest.fn());

    expect(repository.getExistingSerialNumbers).not.toHaveBeenCalled();
    expect(repository.findOrCreateDevice).toHaveBeenCalledTimes(2);
    expect(repository.findOrCreateDevice).toHaveBeenCalledWith(expect.objectContaining({ sourceRow: 2 }), { id: 2, unknownId: 35 });
    expect(repository.findOrCreateDevice).toHaveBeenCalledWith(expect.objectContaining({ sourceRow: 3 }), { id: 2, unknownId: 35 });
    expect(result.skippedRows).toBe(0);
    expect(result.importedRows).toBe(2);
    consoleInfo.mockRestore();
  });

  it("rejects conflicting duplicate serials before any SharePoint operation", async () => {
    const repository = createRepository();
    const service = new ProjectDataImportService({} as any, "https://example.test", repository);
    const first = record(13125, "PRJ-01");
    const second = { ...record(24440, "PRJ-01"), serialNumber: first.serialNumber, deviceName: "Thiết bị khác" };

    await expect(service.importData([first, second], jest.fn())).rejects.toThrow("Không thể nhập dữ liệu");

    expect(repository.findOrCreateCustomer).not.toHaveBeenCalled();
    expect(repository.findOrCreateVendor).not.toHaveBeenCalled();
    expect(repository.findOrCreateDevice).not.toHaveBeenCalled();
    expect(repository.upsertProject).not.toHaveBeenCalled();
  });

  it("writes each project's device list once, batching every row that shares a project code", async () => {
    const repository = createRepository();
    repository.findOrCreateDevice.mockImplementation((record: IParsedProjectRecord) => Promise.resolve({ id: Number(record.sourceRow) * 10, conflicts: [], created: true }));
    const service = new ProjectDataImportService({} as any, "https://example.test", repository);
    const consoleInfo = jest.spyOn(console, "info").mockImplementation(() => undefined);
    const rows = [record(2, "PRJ-01"), record(3, "PRJ-01"), record(4, "PRJ-01")];

    const result = await service.importData(rows, jest.fn());

    expect(repository.upsertProject).toHaveBeenCalledTimes(1);
    expect(repository.upsertProject).toHaveBeenCalledWith(
      expect.objectContaining({ projectCode: "PRJ-01" }),
      expect.objectContaining({ deviceIds: expect.arrayContaining([20, 30, 40]) }),
    );
    expect((repository.upsertProject.mock.calls[0][1] as { deviceIds: number[] }).deviceIds).toHaveLength(3);
    expect((repository.upsertProject.mock.calls[0][1] as { poIds: number[] }).poIds).toEqual([3]);
    expect(result.importedRows).toBe(3);
    consoleInfo.mockRestore();
  });

  it("passes distinct PO IDs from every row in one project group", async () => {
    const repository = createRepository();
    repository.findOrCreateProjectPo.mockImplementation((code: string) => Promise.resolve({
      id: code === "PO-02" ? 4 : 3,
      conflicts: [],
      created: true,
    }));
    repository.findOrCreateDevice.mockImplementation((row: IParsedProjectRecord) => Promise.resolve({
      id: Number(row.sourceRow) * 10,
      conflicts: [],
      created: true,
    }));
    const service = new ProjectDataImportService({} as any, "https://example.test", repository);
    const consoleInfo = jest.spyOn(console, "info").mockImplementation(() => undefined);

    await service.importData([
      record(2, "PRJ-01"),
      { ...record(3, "PRJ-01"), po: "PO-02" },
      { ...record(4, "PRJ-01"), po: "PO-01" },
    ], jest.fn());

    expect(repository.upsertProject).toHaveBeenCalledTimes(1);
    expect((repository.upsertProject.mock.calls[0][1] as { poIds: number[] }).poIds).toEqual([3, 4]);
    consoleInfo.mockRestore();
  });

  it("fails every row in a project group when that project's single batched write fails", async () => {
    const repository = createRepository();
    repository.upsertProject.mockRejectedValue(new Error("SharePoint lỗi"));
    const service = new ProjectDataImportService({} as any, "https://example.test", repository);
    const consoleInfo = jest.spyOn(console, "info").mockImplementation(() => undefined);
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const rows = [record(2, "PRJ-01"), record(3, "PRJ-01")];

    const result = await service.importData(rows, jest.fn());

    expect(result.importedRows).toBe(0);
    expect(result.failedRows).toEqual(expect.arrayContaining([
      expect.objectContaining({ sourceRow: 2, message: "SharePoint lỗi" }),
      expect.objectContaining({ sourceRow: 3, message: "SharePoint lỗi" }),
    ]));
    consoleInfo.mockRestore();
    consoleError.mockRestore();
  });

  it("processes rows using the configured concurrency without dropping any", async () => {
    const repository = createRepository();
    const service = new ProjectDataImportService({} as any, "https://example.test", repository);
    const consoleInfo = jest.spyOn(console, "info").mockImplementation(() => undefined);
    const rows = Array.from({ length: 12 }, (_, i) => record(i + 2, `PRJ-${i}`));

    const result = await service.importData(rows, jest.fn(), 5);

    expect(result.importedRows).toBe(12);
    expect(repository.upsertProject).toHaveBeenCalledTimes(12);
    consoleInfo.mockRestore();
  });

  it("limits the default SharePoint concurrency to three operations", async () => {
    const repository = createRepository();
    let activeCustomerOperations = 0;
    let maxCustomerOperations = 0;
    let activeProjectOperations = 0;
    let maxProjectOperations = 0;
    repository.findOrCreateCustomer.mockImplementation(async () => {
      activeCustomerOperations += 1;
      maxCustomerOperations = Math.max(maxCustomerOperations, activeCustomerOperations);
      await Promise.resolve();
      activeCustomerOperations -= 1;
      return { id: 1, conflicts: [], created: true };
    });
    repository.upsertProject.mockImplementation(async () => {
      activeProjectOperations += 1;
      maxProjectOperations = Math.max(maxProjectOperations, activeProjectOperations);
      await Promise.resolve();
      activeProjectOperations -= 1;
      return [];
    });
    const service = new ProjectDataImportService({} as any, "https://example.test", repository);
    const consoleInfo = jest.spyOn(console, "info").mockImplementation(() => undefined);
    const rows = Array.from({ length: 6 }, (_, i) => ({
      ...record(i + 2, `PRJ-${i}`),
      customer: `KH-${i}`,
    }));

    await service.importData(rows, jest.fn());

    expect(maxCustomerOperations).toBe(3);
    expect(maxProjectOperations).toBe(3);
    consoleInfo.mockRestore();
  });

  it("counts a row whose device already exists as skipped instead of imported", async () => {
    const repository = createRepository();
    repository.findOrCreateDevice.mockResolvedValue({ id: 4, conflicts: [], created: false });
    const service = new ProjectDataImportService({} as any, "https://example.test", repository);
    const consoleInfo = jest.spyOn(console, "info").mockImplementation(() => undefined);

    const result = await service.importData([record(2, "PRJ-01")], jest.fn());

    expect(result).toEqual({ importedRows: 0, failedRows: [], conflicts: [], skippedRows: 1 });
    consoleInfo.mockRestore();
  });

  it("splits imported vs skipped counts within the same project group by device newness", async () => {
    const repository = createRepository();
    repository.findOrCreateDevice.mockImplementation((row: IParsedProjectRecord) =>
      Promise.resolve({ id: Number(row.sourceRow) * 10, conflicts: [], created: row.sourceRow !== 3 }),
    );
    const service = new ProjectDataImportService({} as any, "https://example.test", repository);
    const consoleInfo = jest.spyOn(console, "info").mockImplementation(() => undefined);
    const rows = [record(2, "PRJ-01"), record(3, "PRJ-01"), record(4, "PRJ-01")];

    const result = await service.importData(rows, jest.fn());

    expect(result.importedRows).toBe(2);
    expect(result.skippedRows).toBe(1);
    consoleInfo.mockRestore();
  });

});
