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
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [] }));
    const post = jest.fn()
      .mockResolvedValueOnce(jsonResponse({ Id: 1 }))
      .mockResolvedValueOnce(jsonResponse({ Id: 2 }))
      .mockResolvedValueOnce(jsonResponse({ Id: 3 }))
      .mockResolvedValueOnce(jsonResponse({ Id: 4 }))
      .mockResolvedValueOnce(jsonResponse({ Id: 5 }));
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    const customer = await repository.findOrCreateCustomer(record.customer);
    const vendor = await repository.findOrCreateVendor(record.supplier);
    const po = await repository.findOrCreateProjectPo(record.po);
    const device = await repository.findOrCreateDevice(record, vendor.id);
    await repository.upsertProject(record, { customerId: customer.id, vendorId: vendor.id, poId: po.id, deviceId: device.id });

    const payloads = post.mock.calls.map(call => JSON.parse(call[2].body as string));
    expect(payloads[0]).toMatchObject({ CustomerCode: "KH-01", CustomerName: "KH-01", Region: "Toàn quốc", ServiceGroup: "Bảo hành", CustomerEmail: "", IsActive: true });
    expect(payloads[2]).toMatchObject({ POCode: "PO-01", Title: "PO-01", Status: "Active" });
    expect(payloads[3]).toMatchObject({ DeviceCode: "SN-01", SerialNumberNormalized: "SN-01", Status: "Đang hoạt động", VendorIdId: 2 });
    expect(payloads[4]).toMatchObject({ ProjectCode: "PRJ-01", CustomerIdId: 1, VendorIdId: 2, POIdId: 3, DeviceIdId: { results: [4] } });
    expect(payloads[4]).not.toHaveProperty("Title");
    expect(payloads[4]).not.toHaveProperty("SupplierIdId");
  });

  it("follows next links and reuses existing entities", async () => {
    const nextUrl = "https://example.test/next";
    const get = jest.fn()
      .mockResolvedValueOnce(jsonResponse({ value: [], "@odata.nextLink": nextUrl }))
      .mockResolvedValueOnce(jsonResponse({ value: [{ Id: 7, VendorID: "Cisco", VendorName: "Cisco" }] }));
    const post = jest.fn();
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    await expect(repository.findOrCreateVendor("Cisco")).resolves.toMatchObject({ id: 7, conflicts: [] });
    expect(get.mock.calls[1][0]).toBe(nextUrl);
    expect(post).not.toHaveBeenCalled();
  });

  it("fills only empty project fields and reports conflicting values without overwriting", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [{
      Id: 9, ProjectCode: "PRJ-01", ProjectName: "Tên trên SharePoint", ServiceStartDate: "2021-05-15", ServiceEndDate: "2023-06-15",
      SupStartDate: "", SupEndDate: "", CustomerWarning: "Cảnh báo KH", VendorWarning: "Cảnh báo Vendor", CustomerIdId: 1, VendorIdId: 2, POIdId: 3, DeviceIdId: 4,
    }] }));
    const post = jest.fn();
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    const conflicts = await repository.upsertProject(record, { customerId: 1, vendorId: 2, poId: 3, deviceId: 4 });

    expect(post).not.toHaveBeenCalled();
    expect(conflicts).toEqual([expect.objectContaining({ entity: "Dự án", field: "Tên dự án", existingValue: "Tên trên SharePoint", importValue: "Dự án 1" })]);
  });
});
