import { ProjectDeviceAuditRepository } from "@features/supportImport/repositories/ProjectDeviceAuditRepository";

const jsonResponse = (value: unknown) => ({ ok: true, status: 200, json: async () => value, text: async () => "" });

describe("ProjectDeviceAuditRepository", () => {
  it("reads every page with the required lookup select/expand and never writes SharePoint", async () => {
    const nextUrl = "https://example.test/next-page";
    const get = jest.fn()
      .mockResolvedValueOnce(jsonResponse({
        value: [{
          Id: 1,
          DeviceCode: "SN-01",
          SerialNumberNormalized: "SN-01",
          DeviceName: "Router",
          PartNumber: "PN-01",
          VendorId: { Id: 7, VendorID: "Cisco" },
          SupportStartAt: "2026-01-01T00:00:00Z",
          SupportEndAt: "2027-01-01",
        }],
        "@odata.nextLink": nextUrl,
      }))
      .mockResolvedValueOnce(jsonResponse({
        value: [{ Id: 2, DeviceCode: "SN-02", SerialNumberNormalized: "SN-02", VendorId: { Id: 8, VendorID: "F5" } }],
      }));
    const post = jest.fn();
    const repository = new ProjectDeviceAuditRepository({ get, post } as any, "https://example.test");

    const result = await repository.getAllDevices();

    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({ id: 1, serialNumber: "SN-01", vendorCode: "Cisco", supportStartAt: "2026-01-01T00:00:00Z" });
    expect(get.mock.calls[0][0]).toContain("$top=500");
    expect(get.mock.calls[0][0]).toContain("VendorId/Id");
    expect(get.mock.calls[0][0]).toContain("VendorId/VendorID");
    expect(get.mock.calls[0][0]).toContain("$expand=VendorId");
    expect(get.mock.calls[1][0]).toBe(nextUrl);
    expect(post).not.toHaveBeenCalled();
  });

  it("throws a readable error when SharePoint rejects the audit read", async () => {
    const get = jest.fn().mockResolvedValue({ ok: false, status: 403, json: async () => ({}), text: async () => "Forbidden" });
    const repository = new ProjectDeviceAuditRepository({ get, post: jest.fn() } as any, "https://example.test");

    await expect(repository.getAllDevices()).rejects.toThrow("Không thể đọc danh sách thiết bị");
  });
});
