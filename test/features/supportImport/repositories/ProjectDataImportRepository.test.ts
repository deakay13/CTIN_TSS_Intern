import { ProjectDataImportRepository } from "@features/supportImport/repositories/ProjectDataImportRepository";
import type { IParsedProjectRecord } from "@features/supportImport/services/ProjectDataParser";

const record: IParsedProjectRecord = {
  sourceRow: 2, projectCode: "PRJ-01", projectName: "Dự án 1", po: "PO-01", deviceName: "Router",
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
    await repository.upsertProject(record, { customerId: customer.id, poId: po.id, deviceIds: [device!.id] });

    expect(device).toMatchObject({ id: 4, vendorId: 2, supportStartAt: "2021-05-15", supportEndAt: "2023-06-15" });
    const payloads = post.mock.calls.map(call => JSON.parse(call[2].body as string));
    expect(payloads[0]).toMatchObject({ CustomerCode: "KH-01", CustomerName: "KH-01", Region: "Toàn quốc", ServiceGroup: "Bảo hành", CustomerEmail: "", IsActive: true });
    expect(payloads[0]).not.toHaveProperty("Title");
    expect(payloads[1]).toMatchObject({ POCode: "PO-01", Title: "PO-01", Status: "Active" });
    expect(payloads[2]).toMatchObject({ ProjectCode: "PRJ-01", CustomerIdId: 1, POIdId: [3], DeviceIdId: [4] });
    expect(payloads[2]).not.toHaveProperty("Title");
    expect(payloads[2]).not.toHaveProperty("SupplierIdId");
    expect(payloads[2]).not.toHaveProperty("VendorIdId");
    expect(payloads[2]).not.toHaveProperty("SupStartDate");
    expect(payloads[2]).not.toHaveProperty("SupEndDate");
    expect(payloads[2]).not.toHaveProperty("VendorWarning");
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
      SupStartDate: "", SupEndDate: "", CustomerWarning: "Cảnh báo KH", VendorWarning: "Cảnh báo Vendor", CustomerIdId: 1, VendorIdId: 2, POIdId: 3, DeviceIdId: 4, IsActive: true,
    }] }));
    const post = jest.fn();
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    const conflicts = await repository.upsertProject(record, { customerId: 1, poId: 3, deviceIds: [4] });

    expect(post).not.toHaveBeenCalled();
    expect(conflicts.conflicts).toEqual([expect.objectContaining({ entity: "Dự án", field: "Tên dự án", existingValue: "Tên trên SharePoint", importValue: "Dự án 1" })]);
    expect(conflicts.id).toBe(9);
  });

  it("does not flag a date as conflicting just because SharePoint echoes it back with a time-of-day suffix", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [{
      Id: 9, ProjectCode: "PRJ-01", ProjectName: "Dự án 1", ServiceStartDate: "2021-05-15T07:00:00Z", ServiceEndDate: "2023-06-15T07:00:00Z",
      CustomerWarning: "Cảnh báo KH", CustomerIdId: 1, POIdId: 3, DeviceIdId: 4, IsActive: true,
    }] }));
    const post = jest.fn();
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    const conflicts = await repository.upsertProject(record, { customerId: 1, poId: 3, deviceIds: [4] });

    expect(post).not.toHaveBeenCalled();
    expect(conflicts.conflicts).toEqual([]);
  });

  it("still flags a project date as conflicting when the underlying calendar date genuinely differs", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [{
      Id: 9, ProjectCode: "PRJ-01", ProjectName: "Dự án 1", ServiceStartDate: "2021-05-16T07:00:00Z", ServiceEndDate: "2023-06-15T07:00:00Z",
      CustomerWarning: "Cảnh báo KH", CustomerIdId: 1, POIdId: 3, DeviceIdId: 4, IsActive: true,
    }] }));
    const post = jest.fn();
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    const conflicts = await repository.upsertProject(record, { customerId: 1, poId: 3, deviceIds: [4] });

    expect(post).not.toHaveBeenCalled();
    expect(conflicts.conflicts).toEqual([expect.objectContaining({ field: "Ngày bắt đầu", existingValue: "2021-05-16T07:00:00Z", importValue: "2021-05-15" })]);
  });

  it("does not flag a device support date as conflicting when SharePoint stores the Vietnam date as a UTC timestamp", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [{
      Id: 4, SerialNumberNormalized: "SN-01", DeviceCode: "SN-01", DeviceName: "Router", PartNumber: "PN-01", VendorIdId: 2,
      SupportStartAt: "2026-06-30T17:00:00Z", SupportEndAt: "2026-12-31",
    }] }));
    const repository = new ProjectDataImportRepository({ get, post: jest.fn() } as any, "https://example.test");

    const device = await repository.findOrCreateDevice(
      { ...record, startDateSup: "2026-07-01", endDateSup: "2026-12-31" },
      { id: 2, unknownId: 35 },
    );

    expect(device.conflicts).toEqual([]);
  });

  it("preserves global Device dates because import writes periods on relations", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [{
      Id: 4, SerialNumberNormalized: "SN-01", DeviceCode: "SN-01", DeviceName: "Router", PartNumber: "PN-01", VendorIdId: 2,
      SupportStartAt: "2021-05-31", SupportEndAt: "2024-05-30",
    }] }));
    const post = jest.fn().mockResolvedValue(jsonResponse({}));
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    const device = await repository.findOrCreateDevice(
      { ...record, startDateSup: "2022-05-15", endDateSup: "2024-05-14" },
      { id: 2, unknownId: 35 },
    );

    expect(post).not.toHaveBeenCalled();
    expect(device.conflicts).toEqual([]);
  });

  it("keeps a real SharePoint vendor when the import uses UNKNOWN as its fallback", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [{
      Id: 4, SerialNumberNormalized: "SN-01", DeviceCode: "SN-01", DeviceName: "Router", PartNumber: "PN-01", VendorIdId: 2,
      SupportStartAt: "", SupportEndAt: "",
    }] }));
    const post = jest.fn();
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    const device = await repository.findOrCreateDevice({ ...record, supplier: "" }, { id: 35, unknownId: 35 });

    expect(post).not.toHaveBeenCalled();
    expect(device.conflicts).toEqual([]);
  });

  it("replaces the UNKNOWN lookup when Excel provides a real vendor", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [{
      Id: 4, SerialNumberNormalized: "SN-01", DeviceCode: "SN-01", DeviceName: "Router", PartNumber: "PN-01", VendorIdId: 35,
      SupportStartAt: "", SupportEndAt: "",
    }] }));
    const post = jest.fn().mockResolvedValue(jsonResponse({}));
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    const device = await repository.findOrCreateDevice(record, { id: 2, unknownId: 35 });

    expect(JSON.parse(post.mock.calls[0][2].body as string)).toEqual({ VendorIdId: 2 });
    expect(device.conflicts).toEqual([]);
  });

  it("preserves a different real SharePoint vendor and reports the conflict", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [{
      Id: 4, SerialNumberNormalized: "SN-01", DeviceCode: "SN-01", DeviceName: "Router", PartNumber: "PN-01", VendorIdId: 3,
      SupportStartAt: "", SupportEndAt: "",
    }] }));
    const post = jest.fn();
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    const device = await repository.findOrCreateDevice(record, { id: 2, unknownId: 35 });

    expect(post).not.toHaveBeenCalled();
    expect(device.conflicts).toEqual([
      expect.objectContaining({ field: "Nhà cung cấp", existingValue: "3", importValue: "2" }),
    ]);
  });

  it("uses an array when filling an empty multi-value device lookup", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [{
      Id: 9, ProjectCode: "PRJ-01", ProjectName: "Dự án 1", ServiceStartDate: "2021-05-15", ServiceEndDate: "2023-06-15",
      SupStartDate: "", SupEndDate: "", CustomerWarning: "Cảnh báo KH", VendorWarning: "Cảnh báo Vendor", CustomerIdId: 1, VendorIdId: 2, POIdId: 3, DeviceIdId: "", IsActive: true,
    }] }));
    const post = jest.fn().mockResolvedValue(jsonResponse({}));
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    await repository.upsertProject(record, { customerId: 1, poId: 3, deviceIds: [4] });

    expect(JSON.parse(post.mock.calls[0][2].body as string)).toEqual({ DeviceIdId: [4] });
  });

  it("keeps existing device links when a license or software row has no serial", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [{
      Id: 9, ProjectCode: "PRJ-01", ProjectName: "Dự án 1", ServiceStartDate: "2021-05-15", ServiceEndDate: "2023-06-15",
      CustomerWarning: "Cảnh báo KH", CustomerIdId: 1, POIdId: 3, DeviceIdId: [4], IsActive: true,
    }] }));
    const post = jest.fn();
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    await repository.upsertProject({ ...record, serialNumber: "" }, { customerId: 1, poId: 3, deviceIds: [] });

    expect(post).not.toHaveBeenCalled();
  });

  it("backfills IsActive=true for an existing project that never had it set (bulk import never wrote it before this fix)", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [{
      Id: 9, ProjectCode: "PRJ-01", ProjectName: "Dự án 1", ServiceStartDate: "2021-05-15", ServiceEndDate: "2023-06-15",
      CustomerWarning: "Cảnh báo KH", CustomerIdId: 1, POIdId: 3, DeviceIdId: [4], IsActive: null,
    }] }));
    const post = jest.fn().mockResolvedValue(jsonResponse({}));
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    await repository.upsertProject(record, { customerId: 1, poId: 3, deviceIds: [4] });

    expect(JSON.parse(post.mock.calls[0][2].body as string)).toEqual({ IsActive: true });
  });

  it("never overrides an explicit IsActive=false (an admin deliberately deactivated the project)", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [{
      Id: 9, ProjectCode: "PRJ-01", ProjectName: "Dự án 1", ServiceStartDate: "2021-05-15", ServiceEndDate: "2023-06-15",
      CustomerWarning: "Cảnh báo KH", CustomerIdId: 1, POIdId: 3, DeviceIdId: [4], IsActive: false,
    }] }));
    const post = jest.fn();
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    await repository.upsertProject(record, { customerId: 1, poId: 3, deviceIds: [4] });

    expect(post).not.toHaveBeenCalled();
  });

  it("creates a project without a PO lookup when the import row has no PO", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [] }));
    const post = jest.fn().mockResolvedValue(jsonResponse({ Id: 5 }));
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    await repository.upsertProject({ ...record, po: "" }, { customerId: 1, deviceIds: [4] });

    expect(JSON.parse(post.mock.calls[0][2].body as string)).toHaveProperty("POIdId", []);
  });

  it("sends null instead of an empty string for ServiceStartDate/ServiceEndDate on a new project (SharePoint rejects '' for Edm.DateTimeOffset)", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [] }));
    const post = jest.fn().mockResolvedValue(jsonResponse({ Id: 5 }));
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    await repository.upsertProject({ ...record, startDate: "", endDate: "" }, { customerId: 1, poId: 3, deviceIds: [4] });

    const payload = JSON.parse(post.mock.calls[0][2].body as string);
    expect(payload.ServiceStartDate).toBeNull();
    expect(payload.ServiceEndDate).toBeNull();
  });

  it("does not throw when SharePoint returns 204 No Content with an empty body for a MERGE patch", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [{
      Id: 9, ProjectCode: "PRJ-01", ProjectName: "", ServiceStartDate: "2021-05-15", ServiceEndDate: "2023-06-15",
      SupStartDate: "", SupEndDate: "", CustomerWarning: "Cảnh báo KH", VendorWarning: "Cảnh báo Vendor", CustomerIdId: 1, VendorIdId: 2, POIdId: 3, DeviceIdId: 4,
    }] }));
    const post = jest.fn().mockResolvedValue({ ok: true, json: async () => { throw new SyntaxError("Unexpected end of JSON input"); } });
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    await expect(repository.upsertProject(record, { customerId: 1, poId: 3, deviceIds: [4] })).resolves.toEqual(expect.objectContaining({ id: 9, conflicts: [], created: false }));
  });

  it("merges PO lookup IDs across repeated project upserts and ignores duplicate PO IDs", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [] }));
    const post = jest.fn().mockResolvedValue(jsonResponse({ Id: 9 }));
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    await repository.upsertProject(record, { customerId: 1, poIds: [3], deviceIds: [4] });
    await repository.upsertProject({ ...record, serialNumber: "SN-02" }, { customerId: 1, poIds: [4], deviceIds: [5] });
    await repository.upsertProject({ ...record, serialNumber: "SN-03" }, { customerId: 1, poIds: [3], deviceIds: [] });

    const projectPosts = post.mock.calls.filter(call => String(call[0]).includes("TSS_Projects"));
    expect(projectPosts).toHaveLength(2);
    expect(JSON.parse(projectPosts[0][2].body as string).POIdId).toEqual([3]);
    const patchCall = projectPosts[1];
    expect((patchCall[2] as { headers?: Record<string, string> }).headers?.["X-HTTP-Method"]).toBe("MERGE");
    expect(JSON.parse(patchCall[2].body as string)).toEqual(expect.objectContaining({ POIdId: [3, 4], DeviceIdId: [4, 5] }));
  });

  it("retries a read that SharePoint throttled (429), honoring Retry-After", async () => {
    const throttled = { ok: false, status: 429, headers: { get: (name: string) => (name === "Retry-After" ? "0" : null) }, json: async () => ({}), text: async () => "" };
    const get = jest.fn()
      .mockResolvedValueOnce(throttled)
      .mockResolvedValueOnce(jsonResponse({ value: [] }));
    const post = jest.fn().mockResolvedValue(jsonResponse({ Id: 1 }));
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    const result = await repository.findOrCreateVendor("Cisco");

    expect(result.id).toBe(1);
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("retries a write that SharePoint throttled (429) and succeeds once it stops rejecting", async () => {
    const throttled = { ok: false, status: 429, headers: { get: () => "0" }, json: async () => ({}), text: async () => "" };
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [] }));
    const post = jest.fn()
      .mockResolvedValueOnce(throttled)
      .mockResolvedValueOnce(jsonResponse({ Id: 9 }));
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    const result = await repository.findOrCreateVendor("Cisco");

    expect(result.id).toBe(9);
    expect(post).toHaveBeenCalledTimes(2);
  });

  it("does not retry a genuine failure that is not throttling", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [] }));
    const post = jest.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}), text: async () => "Internal Server Error" });
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    await expect(repository.findOrCreateVendor("Cisco")).rejects.toThrow();
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("returns the set of existing device serial numbers, normalized", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [
      { Id: 1, SerialNumberNormalized: "SN-01" },
      { Id: 2, SerialNumberNormalized: "SN-02" },
    ] }));
    const repository = new ProjectDataImportRepository({ get, post: jest.fn() } as any, "https://example.test");

    const serials = await repository.getExistingSerialNumbers();

    expect(serials).toEqual(new Set(["sn-01", "sn-02"]));
  });

  it("does not create a duplicate SharePoint record when the same new key is resolved concurrently", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [] }));
    const post = jest.fn().mockResolvedValue(jsonResponse({ Id: 1 }));
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");

    const [first, second] = await Promise.all([
      repository.findOrCreateCustomer("KH-01"),
      repository.findOrCreateCustomer("KH-01"),
    ]);

    expect(first.id).toBe(1);
    expect(second.id).toBe(1);
    expect(post.mock.calls.filter(call => String(call[0]).includes("TSS_Customers"))).toHaveLength(1);
  });

  it("keeps every device association when two rows for the same project upsert concurrently", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [] }));
    const post = jest.fn().mockResolvedValue(jsonResponse({ Id: 9 }));
    const repository = new ProjectDataImportRepository({ get, post } as any, "https://example.test");
    const first = { ...record, serialNumber: "SN-01" };
    const second = { ...record, serialNumber: "SN-02" };

    await Promise.all([
      repository.upsertProject(first, { customerId: 1, deviceIds: [4] }),
      repository.upsertProject(second, { customerId: 1, deviceIds: [5] }),
    ]);

    const projectPosts = post.mock.calls.filter(call => String(call[0]).includes("TSS_Projects"));
    expect(projectPosts).toHaveLength(2);
    const patchCall = projectPosts.find(call => (call[2] as { headers?: Record<string, string> })?.headers?.["X-HTTP-Method"] === "MERGE");
    const patchBody = JSON.parse(patchCall![2].body as string);
    expect(patchBody.DeviceIdId).toHaveLength(2);
    expect(patchBody.DeviceIdId).toEqual(expect.arrayContaining([4, 5]));
  });
});
