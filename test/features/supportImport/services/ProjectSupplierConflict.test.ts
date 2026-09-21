import { prepareProjectDeviceSource } from "@features/supportImport/services/ProjectDeviceSourcePolicy";
import { ProjectDeviceAuditService } from "@features/supportImport/services/ProjectDeviceAuditService";
import { buildProjectImportPreview } from "@features/supportImport/services/ProjectImportComparison";
import { createProjectImportPlan } from "@features/supportImport/services/ProjectImportPlan";
import { ProjectDataImportService } from "@features/supportImport/services/ProjectDataImportService";
import { ProjectDataImportRepository, type IProjectDataImportRepository } from "@features/supportImport/repositories/ProjectDataImportRepository";
import type { IParsedProjectRecord } from "@features/supportImport/services/ProjectDataParser";
import type { IProjectDeviceAuditSharePointItem } from "@features/supportImport/repositories/ProjectDeviceAuditRepository";

const row = (overrides: Partial<IParsedProjectRecord> = {}): IParsedProjectRecord => ({
  sourceRow: 2, projectCode: "P1", projectName: "Dự án", po: "", deviceName: "Router", partNumber: "PN1",
  serialNumber: "SN1", customer: "C1", startDate: "", endDate: "", supplier: "Siemens",
  startDateSup: "", endDateSup: "", customerWarning: "", vendorWarning: "", snWarranty: "", updatedDate: "",
  ...overrides,
});
const device = (overrides: Partial<IProjectDeviceAuditSharePointItem> = {}): IProjectDeviceAuditSharePointItem => ({
  id: 10, deviceCode: "SN1", serialNumber: "SN1", deviceName: "Router", partNumber: "PN1",
  vendorCode: "Siemens", supportStartAt: "", supportEndAt: "", ...overrides,
});
const conflictingRows = (): IParsedProjectRecord[] => [row(), row({ sourceRow: 3, projectCode: "P2", supplier: "Sophos" })];
const reader = (devices: IProjectDeviceAuditSharePointItem[]) => ({ getAllDevices: jest.fn().mockResolvedValue(devices) });
const repository = (): jest.Mocked<IProjectDataImportRepository> => ({
  findOrCreateCustomer: jest.fn().mockResolvedValue({ id: 1, conflicts: [], created: false }),
  findOrCreateVendor: jest.fn().mockResolvedValue({ id: 35, conflicts: [], created: false }),
  findOrCreateProjectPo: jest.fn().mockResolvedValue({ id: 3, conflicts: [], created: false }),
  findOrCreateDevice: jest.fn().mockResolvedValue({ id: 10, conflicts: [], created: false }),
  upsertProject: jest.fn().mockResolvedValue({ id: 9, conflicts: [], created: false }), getExistingSerialNumbers: jest.fn().mockResolvedValue(new Set()),
});

describe("conflicting Excel suppliers with an existing SharePoint supplier", () => {
  beforeEach(() => {
    jest.spyOn(console, "info").mockImplementation(() => undefined);
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it.each(["Siemens", "Sophos", "A third vendor"])("preserves %s without changing the original Excel cells", async vendorCode => {
    const records = conflictingRows();
    const devices = [device({ vendorCode })];
    const prepared = prepareProjectDeviceSource(records, devices);
    expect(prepared.issues).toEqual([]);
    expect(prepared.records.every(record => record.preserveExistingSupplier)).toBe(true);
    expect(prepared.records.map(record => record.supplier)).toEqual(["Siemens", "Sophos"]);
    expect(records).toEqual(conflictingRows());
    const audit = await new ProjectDeviceAuditService(reader(devices)).audit(records);
    expect(audit.issues).toEqual([]);
    const preview = buildProjectImportPreview(records, devices, []);
    expect(preview.map(record => record.status)).toEqual(["link", "link"]);
    expect(preview[1].details.find(field => field.field === "supplier")).toMatchObject({
      previous: vendorCode, incoming: "Sophos", changed: false,
      resultLabel: expect.stringContaining("giữ nhà cung cấp"),
    });
    const plan = createProjectImportPlan(records, preview, audit.issues, audit.devices);
    expect(plan.eligibleProjectCount).toBe(2);
    expect(plan.heldRows).toEqual([]);
    expect(plan.eligibleRecords).toEqual(prepared.records);
  });

  it.each([
    ["new device", []], ["blank supplier", [device({ vendorCode: "" })]],
    ["UNKNOWN supplier", [device({ vendorCode: " unknown " })]],
    ["duplicate SharePoint serial", [device(), device({ id: 11 })]],
  ] as Array<[string, IProjectDeviceAuditSharePointItem[]]>)("retains the conflict for %s", async (_label, devices) => {
    const records = conflictingRows();
    const audit = await new ProjectDeviceAuditService(reader(devices)).audit(records);
    expect(audit.issues).toEqual(expect.arrayContaining([expect.objectContaining({ code: "EXCEL_CONFLICT", field: "VendorId" })]));
    const preview = buildProjectImportPreview(records, devices, []);
    expect(preview.every(record => record.status === "invalid")).toBe(true);
    expect(createProjectImportPlan(records, preview, audit.issues, devices).eligibleRecords).toEqual([]);
    const repo = repository();
    await expect(new ProjectDataImportService({} as any, "https://example.test", repo, reader(devices))
      .importData(records, jest.fn())).rejects.toThrow("Không thể nhập dữ liệu");
    expect(repo.findOrCreateVendor).not.toHaveBeenCalled();
    expect(repo.findOrCreateDevice).not.toHaveBeenCalled();
    expect(repo.upsertProject).not.toHaveBeenCalled();
  });

  it.each(["deviceName", "partNumber", "startDateSup", "endDateSup"] as const)("blocks conflicting %s within one project", field => {
    const records = [row({ po: "PO1", [field]: field.endsWith("Sup") ? "2026-01-01" : "first" }),
      row({ po: "PO1", sourceRow: 3, supplier: "Sophos", [field]: field.endsWith("Sup") ? "2026-03-01" : "second" })];
    const prepared = prepareProjectDeviceSource(records, [device()]);
    expect(prepared.issues).toHaveLength(1);
    expect(prepared.issues[0].field).not.toBe("VendorId");
    const preview = buildProjectImportPreview(records, [device()], []);
    expect(preview.every(record => record.status === "invalid")).toBe(true);
  });

  it("allows repeated project/serial rows while preserving the known supplier", () => {
    const records = [row(), row({ sourceRow: 3, supplier: "Sophos" })];
    const preview = buildProjectImportPreview(records, [device()], []);
    expect(preview.map(record => record.status)).toEqual(["link", "link"]);
    expect(preview.every(record => record.messages.length === 0)).toBe(true);
    expect(preview.every(record => record.details.find(field => field.field === "supplier")?.changed === false)).toBe(true);
  });

  it("imports conflicting suppliers without resolving either Excel vendor", async () => {
    const repo = repository();
    const liveReader = reader([device()]);
    const service = new ProjectDataImportService({} as any, "https://example.test", repo, liveReader);
    const result = await service.importData(conflictingRows(), jest.fn());
    expect(liveReader.getAllDevices).toHaveBeenCalledTimes(1);
    expect(repo.findOrCreateVendor.mock.calls).toEqual([["UNKNOWN"]]);
    expect(repo.findOrCreateDevice).toHaveBeenCalledTimes(2);
    repo.findOrCreateDevice.mock.calls.forEach(call => expect(call[1]).toEqual({ id: 35, unknownId: 35, preserveExisting: true }));
    expect(repo.upsertProject).toHaveBeenCalledTimes(2);
    expect(result.failedRows).toEqual([]);
  });

  it("carries preserve intent when only one of the projects is eligible", async () => {
    const records = [row(), row({ sourceRow: 3, projectCode: "P2", projectName: "", supplier: "Sophos" })];
    const devices = [device()];
    const plan = createProjectImportPlan(records, buildProjectImportPreview(records, devices, []), [], devices);
    expect(plan.eligibleRecords).toHaveLength(1);
    expect(plan.eligibleRecords[0]).toMatchObject({ preserveExistingSupplier: true });
    const repo = repository();
    await new ProjectDataImportService({} as any, "https://example.test", repo, reader(devices)).importData(plan.eligibleRecords, jest.fn());
    expect(repo.findOrCreateVendor.mock.calls).toEqual([["UNKNOWN"]]);
    expect(repo.findOrCreateDevice.mock.calls[0][1].preserveExisting).toBe(true);
    const staleRepo = repository();
    await expect(new ProjectDataImportService({} as any, "https://example.test", staleRepo, reader([device({ vendorCode: "UNKNOWN" })]))
      .importData(plan.eligibleRecords, jest.fn())).rejects.toThrow("Không thể nhập dữ liệu");
    expect(staleRepo.findOrCreateCustomer).not.toHaveBeenCalled();
  });

  it("does not suppress a single unambiguous Excel supplier mismatch", async () => {
    const audit = await new ProjectDeviceAuditService(reader([device()])).audit([row({ supplier: "Sophos" })]);
    expect(audit.issues).toEqual([expect.objectContaining({ field: "VendorId", code: "VALUE_MISMATCH" })]);
  });

  it.each([2, 35, null])("never writes VendorIdId in preserve mode even when its live value is %s", async vendorId => {
    const get = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ value: [{
      Id: 10, SerialNumberNormalized: "SN1", DeviceCode: "SN1", DeviceName: "Router", PartNumber: "PN1", VendorIdId: vendorId,
    }] }) });
    const post = jest.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    const repo = new ProjectDataImportRepository({ get, post } as any, "https://example.test");
    const result = await repo.findOrCreateDevice(row({ startDateSup: "2026-01-01" }), { id: 35, unknownId: 35, preserveExisting: true });
    expect(result.conflicts).toEqual([]);
    expect(post).not.toHaveBeenCalled();
  });

  it("does not recreate a device that disappeared after the supplier check", async () => {
    const get = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ value: [] }) });
    const post = jest.fn();
    const repo = new ProjectDataImportRepository({ get, post } as any, "https://example.test");
    await expect(repo.findOrCreateDevice(row(), { id: 35, unknownId: 35, preserveExisting: true })).rejects.toThrow("không còn tồn tại");
    expect(post).not.toHaveBeenCalled();
  });
});
