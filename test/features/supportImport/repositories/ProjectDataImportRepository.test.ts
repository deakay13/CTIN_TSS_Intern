import { ProjectDataImportRepository } from "@features/supportImport/repositories/ProjectDataImportRepository";
import type { IParsedProjectRecord } from "@features/supportImport/services/ProjectDataParser";

const record: IParsedProjectRecord = {
  sourceRow: 2, id: "1", projectCode: "PRJ-01", projectName: "Dự án 1", po: "PO-01", deviceName: "Router",
  partNumber: "PN-01", serialNumber: "SN-01", customer: "KH-01", startDate: "2021-05-15", endDate: "2023-06-15",
  supplier: "Cisco", startDateSup: "", endDateSup: "", customerWarning: "Cảnh báo KH", vendorWarning: "Cảnh báo Vendor", snWarranty: "",
};

const jsonResponse = (value: unknown) => ({ ok: true, json: async () => value });

describe("ProjectDataImportRepository", () => {
  it("creates missing references with approved defaults and upserts the project with proper lookups", async () => {
    const get = jest.fn()
      .mockResolvedValueOnce(jsonResponse({ value: [] }))
      .mockResolvedValueOnce(jsonResponse({ value: [] }))
      .mockResolvedValueOnce(jsonResponse({ value: [{ Id: 4, SerialNumberNormalized: "SN-01", VendorIdId: 2, SupportStartAt: "2021-05-15", SupportEndAt: "2023-06-15" }] }))
      .mockResolvedValueOnce(jsonResponse({ value: [] }));
    const post = jest.fn()
      .mockResolvedValueOnce(jsonResponse({ Id: 1 }))
      .mockResolvedValueOnce(jsonResponse({ Id: 3 }))
      .mockResolvedValueOnce(jsonResponse({ Id: 5 }));
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    const customer = await repository.findOrCreateCustomer(record.customer);
    const po = await repository.findOrCreateProjectPo(record.po);
    const device = await repository.findDeviceBySerialNumber(record.serialNumber);
    await repository.upsertProject(record, { customerId: customer.id, vendorId: device!.vendorId, poId: po.id, deviceId: device!.id, supStartDate: device!.supportStartAt, supEndDate: device!.supportEndAt });

    expect(device).toMatchObject({ id: 4, vendorId: 2, supportStartAt: "2021-05-15", supportEndAt: "2023-06-15" });
    const payloads = post.mock.calls.map(call => JSON.parse(call[2].body as string));
    expect(payloads[0]).toMatchObject({ CustomerCode: "KH-01", CustomerName: "KH-01", Region: "Toàn quốc", ServiceGroup: "Bảo hành", CustomerEmail: "", IsActive: true });
    expect(payloads[0]).not.toHaveProperty("Title");
    expect(payloads[1]).toMatchObject({ POCode: "PO-01", Title: "PO-01", Status: "Active" });
    expect(payloads[2]).toMatchObject({ ProjectCode: "PRJ-01", CustomerIdId: 1, VendorIdId: 2, POIdId: 3, DeviceIdId: [4], SupStartDate: "2021-05-15", SupEndDate: "2023-06-15" });
    expect(payloads[2]).not.toHaveProperty("Title");
    expect(payloads[2]).not.toHaveProperty("SupplierIdId");
    expect(post.mock.calls.some(call => String(call[0]).includes("TSS_Devices"))).toBe(false);
  });

  it("follows next links and returns the device's support dates and vendor", async () => {
    const nextUrl = "https://example.test/next";
    const get = jest.fn()
      .mockResolvedValueOnce(jsonResponse({ value: [], "@odata.nextLink": nextUrl }))
      .mockResolvedValueOnce(jsonResponse({ value: [{ Id: 7, SerialNumberNormalized: "SN-01", VendorIdId: 2, SupportStartAt: "2021-05-15", SupportEndAt: "2023-06-15" }] }));
    const repository = new ProjectDataImportRepository({ get, post: jest.fn() } as any, "https://example.test");

    await expect(repository.findDeviceBySerialNumber("SN-01")).resolves.toMatchObject({ id: 7, vendorId: 2, supportStartAt: "2021-05-15", supportEndAt: "2023-06-15" });
    expect(get.mock.calls[1][0]).toBe(nextUrl);
  });

  it("returns undefined when the device serial number is not found", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [] }));
    const repository = new ProjectDataImportRepository({ get, post: jest.fn() } as any, "https://example.test");

    await expect(repository.findDeviceBySerialNumber("SN-99")).resolves.toBeUndefined();
  });

  it("fills only empty project fields and reports conflicting values without overwriting", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [{
      Id: 9, ProjectCode: "PRJ-01", ProjectName: "Tên trên SharePoint", ServiceStartDate: "2021-05-15", ServiceEndDate: "2023-06-15",
      SupStartDate: "", SupEndDate: "", CustomerWarning: "Cảnh báo KH", VendorWarning: "Cảnh báo Vendor", CustomerIdId: 1, VendorIdId: 2, POIdId: 3, DeviceIdId: 4,
    }] }));
    const post = jest.fn();
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    const conflicts = await repository.upsertProject(record, { customerId: 1, vendorId: 2, poId: 3, deviceId: 4, supStartDate: "", supEndDate: "" });

    expect(post).not.toHaveBeenCalled();
    expect(conflicts).toEqual([expect.objectContaining({ entity: "Dự án", field: "Tên dự án", existingValue: "Tên trên SharePoint", importValue: "Dự án 1" })]);
  });

  it("uses an array when filling an empty multi-value device lookup", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [{
      Id: 9, ProjectCode: "PRJ-01", ProjectName: "Dự án 1", ServiceStartDate: "2021-05-15", ServiceEndDate: "2023-06-15",
      SupStartDate: "", SupEndDate: "", CustomerWarning: "Cảnh báo KH", VendorWarning: "Cảnh báo Vendor", CustomerIdId: 1, VendorIdId: 2, POIdId: 3, DeviceIdId: "",
    }] }));
    const post = jest.fn().mockResolvedValue(jsonResponse({}));
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    await repository.upsertProject(record, { customerId: 1, vendorId: 2, poId: 3, deviceId: 4, supStartDate: "", supEndDate: "" });

    expect(JSON.parse(post.mock.calls[0][2].body as string)).toEqual({ DeviceIdId: [4] });
  });

  it("creates a project without a PO lookup when the import row has no PO", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [] }));
    const post = jest.fn().mockResolvedValue(jsonResponse({ Id: 5 }));
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    await repository.upsertProject({ ...record, po: "" }, { customerId: 1, vendorId: 2, deviceId: 4, supStartDate: "2021-05-15", supEndDate: "2023-06-15" });

    expect(JSON.parse(post.mock.calls[0][2].body as string)).not.toHaveProperty("POIdId");
  });

  it("does not throw when SharePoint returns 204 No Content with an empty body for a MERGE patch", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [{
      Id: 9, ProjectCode: "PRJ-01", ProjectName: "", ServiceStartDate: "2021-05-15", ServiceEndDate: "2023-06-15",
      SupStartDate: "", SupEndDate: "", CustomerWarning: "Cảnh báo KH", VendorWarning: "Cảnh báo Vendor", CustomerIdId: 1, VendorIdId: 2, POIdId: 3, DeviceIdId: 4,
    }] }));
    const post = jest.fn().mockResolvedValue({ ok: true, json: async () => { throw new SyntaxError("Unexpected end of JSON input"); } });
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    await expect(repository.upsertProject(record, { customerId: 1, vendorId: 2, poId: 3, deviceId: 4, supStartDate: "", supEndDate: "" })).resolves.toEqual([]);
  });
});
