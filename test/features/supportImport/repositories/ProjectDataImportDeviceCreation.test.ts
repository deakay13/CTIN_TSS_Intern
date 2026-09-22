import { ProjectDataImportRepository } from "@features/supportImport/repositories/ProjectDataImportRepository";
import type { IParsedProjectRecord } from "@features/supportImport/services/ProjectDataParser";

const record: IParsedProjectRecord = {
  sourceRow: 2, projectCode: "PRJ-01", projectName: "Dự án 1", po: "", deviceName: "Router",
  partNumber: "PN-01", serialNumber: "SN-01", customer: "KH-01", startDate: "2021-05-15", endDate: "2023-06-15",
  supplier: "Cisco", startDateSup: "2026-07-01", endDateSup: "2026-12-31", customerWarning: "", vendorWarning: "", snWarranty: "",
};

const jsonResponse = (value: unknown) => ({ ok: true, json: async () => value });

describe("ProjectDataImportRepository device creation", () => {
  it("creates a missing device without Title", async () => {
    const get = jest.fn()
      .mockResolvedValueOnce(jsonResponse({ value: [] }))
      .mockResolvedValueOnce(jsonResponse({ value: [] }));
    const post = jest.fn()
      .mockResolvedValueOnce(jsonResponse({ Id: 2 }))
      .mockResolvedValueOnce(jsonResponse({ Id: 4 }));
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    const vendor = await repository.findOrCreateVendor(record.supplier);
    const device = await repository.findOrCreateDevice(record, { id: vendor.id, unknownId: 35 });

    expect(device).toEqual({ id: 4, conflicts: [], created: true });
    const devicePayload = JSON.parse(post.mock.calls[1][2].body as string);
    expect(devicePayload).toMatchObject({
      DeviceCode: "SN-01",
      SerialNumberNormalized: "SN-01",
      DeviceName: "Router",
      PartNumber: "PN-01",
      Status: "Operating",
      VendorIdId: 2,
    });
    expect(devicePayload).not.toHaveProperty("Title");
    expect(devicePayload).not.toHaveProperty("SupportStartAt");
    expect(devicePayload).not.toHaveProperty("SupportEndAt");
  });

  it("creates a device with the UNKNOWN lookup when the supplier is blank", async () => {
    const get = jest.fn().mockResolvedValueOnce(jsonResponse({ value: [] }));
    const post = jest.fn().mockResolvedValueOnce(jsonResponse({ Id: 4 }));
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    const device = await repository.findOrCreateDevice({ ...record, supplier: "" }, { id: 35, unknownId: 35 });

    expect(device).toEqual({ id: 4, conflicts: [], created: true });
    const devicePayload = JSON.parse(post.mock.calls[0][2].body as string);
    expect(devicePayload).toHaveProperty("VendorIdId", 35);
  });

  it("reuses created references and appends devices to the same project", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [] }));
    const post = jest.fn()
      .mockResolvedValueOnce(jsonResponse({ Id: 1 }))
      .mockResolvedValueOnce(jsonResponse({ Id: 2 }))
      .mockResolvedValueOnce(jsonResponse({ Id: 4 }))
      .mockResolvedValueOnce(jsonResponse({ Id: 5 }))
      .mockResolvedValueOnce(jsonResponse({ Id: 6 }))
      .mockResolvedValueOnce(jsonResponse({}));
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");
    const first = { ...record, projectCode: "PRJ-01", serialNumber: "SN-01" };
    const second = { ...record, projectCode: "PRJ-01", serialNumber: "SN-02", deviceName: "Switch" };

    const customer = await repository.findOrCreateCustomer(first.customer);
    const vendor = await repository.findOrCreateVendor(first.supplier);
    const firstDevice = await repository.findOrCreateDevice(first, { id: vendor.id, unknownId: 35 });
    await repository.upsertProject(first, { customerId: customer.id, deviceIds: [firstDevice.id] });

    const sameCustomer = await repository.findOrCreateCustomer(second.customer);
    const sameVendor = await repository.findOrCreateVendor(second.supplier);
    const secondDevice = await repository.findOrCreateDevice(second, { id: sameVendor.id, unknownId: 35 });
    await repository.upsertProject(second, { customerId: sameCustomer.id, deviceIds: [secondDevice.id] });

    expect(sameCustomer.id).toBe(1);
    expect(sameVendor.id).toBe(2);
    expect(post.mock.calls.filter(call => String(call[0]).includes("TSS_Customers"))).toHaveLength(1);
    expect(post.mock.calls.filter(call => String(call[0]).includes("TSS_Vendor"))).toHaveLength(1);
    expect(post.mock.calls.filter(call => String(call[0]).includes("TSS_Devices"))).toHaveLength(2);
    expect(JSON.parse(post.mock.calls[5][2].body as string)).toEqual({ DeviceIdId: [4, 6] });
  });
});
