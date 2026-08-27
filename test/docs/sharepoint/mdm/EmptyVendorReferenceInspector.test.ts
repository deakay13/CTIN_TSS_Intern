// eslint-disable-next-line @typescript-eslint/no-var-requires
const inspector = require("../../../../.docs/knowledge/sharepoint/MDM/vendor/inspect-empty-vendor-references.js");

const jsonResponse = (value: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => JSON.stringify(value),
});

describe("empty vendor reference inspector", () => {
  it("reads blank vendors and their device/project references using GET requests only", async () => {
    const fetchImpl = jest.fn(async (url: string) => {
      if (url.includes("TSS_Vendor") && url.includes("VendorID,VendorName")) {
        return jsonResponse({
          value: [
            { Id: 8, Title: "", VendorID: "", VendorName: "" },
            { Id: 9, Title: "Cisco", VendorID: "Cisco", VendorName: "Cisco" },
          ],
        });
      }
      if (url.includes("TSS_Devices")) {
        expect(url).toContain("VendorId/Id");
        expect(url).toContain("$expand=VendorId");
        expect(url).toContain("$filter=VendorId/Id eq 8");
        return jsonResponse({
          value: [{ Id: 101, DeviceCode: "SN-01", DeviceName: "Thiết bị A", SerialNumberNormalized: "SN-01", PartNumber: "PN-01", VendorId: { Id: 8 } }],
        });
      }
      if (url.includes("TSS_Projects")) {
        expect(url).toContain("VendorId/Id");
        expect(url).toContain("$expand=VendorId");
        expect(url).toContain("$filter=VendorId/Id eq 8");
        return jsonResponse({ value: [] });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    const consoleImpl = { table: jest.fn(), log: jest.fn() };

    const result = await inspector.inspectEmptyVendorReferences({
      fetchImpl,
      origin: "https://ctinhn.sharepoint.com",
      consoleImpl,
    });

    expect(result.summary).toEqual([{
      vendorItemId: 8,
      title: "",
      deviceReferenceCount: 1,
      projectReferenceCount: 0,
      safeToDeleteInCheckedLists: false,
    }]);
    expect(result.deviceReferences).toEqual([expect.objectContaining({ vendorItemId: 8, deviceItemId: 101, serialNumber: "SN-01" })]);
    expect(consoleImpl.table).toHaveBeenCalledTimes(1);
    const calls = fetchImpl.mock.calls as unknown as Array<[string, RequestInit]>;
    expect(calls).toHaveLength(3);
    expect(calls.every(([, init]) => init.method === "GET")).toBe(true);
  });

  it("follows paging and marks a blank vendor safe only when both checked lists have no references", async () => {
    const fetchImpl = jest.fn(async (url: string) => {
      if (url.includes("TSS_Vendor") && url.includes("VendorID,VendorName")) {
        return jsonResponse({ value: [{ Id: 7, Title: "", VendorID: null, VendorName: null }] });
      }
      if (url.includes("TSS_Devices")) {
        return jsonResponse({ value: [], "@odata.nextLink": "https://ctinhn.sharepoint.com/next-device-page" });
      }
      if (url.includes("next-device-page")) return jsonResponse({ value: [] });
      if (url.includes("TSS_Projects")) return jsonResponse({ value: [] });
      throw new Error(`Unexpected URL: ${url}`);
    });

    const result = await inspector.inspectEmptyVendorReferences({
      fetchImpl,
      origin: "https://ctinhn.sharepoint.com",
      consoleImpl: { table: jest.fn(), log: jest.fn() },
    });

    expect(result.summary[0]).toMatchObject({ vendorItemId: 7, safeToDeleteInCheckedLists: true });
    expect(fetchImpl.mock.calls.some(([url]) => url.includes("next-device-page"))).toBe(true);
  });

  it("refuses to run outside the CTIN SharePoint tenant origin", async () => {
    await expect(inspector.inspectEmptyVendorReferences({
      fetchImpl: jest.fn(),
      origin: "https://example.com",
      consoleImpl: { table: jest.fn(), log: jest.fn() },
    })).rejects.toThrow("EMPTY_VENDOR_REFERENCE_INSPECTION_WRONG_ORIGIN");
  });

  it("downloads the detailed JSON report only when requested", async () => {
    const originalBlob = (global as any).Blob;
    const originalDocument = (global as any).document;
    const originalUrl = (global as any).URL;
    let serialized = "";
    let clicked = false;
    class FakeBlob {
      public constructor(parts: string[]) { serialized = parts.join(""); }
    }
    (global as any).Blob = FakeBlob;
    (global as any).URL = { createObjectURL: () => "blob:empty-vendor-report", revokeObjectURL: jest.fn() };
    (global as any).document = {
      body: { appendChild: jest.fn(), removeChild: jest.fn() },
      createElement: () => ({ click: () => { clicked = true; }, set href(_value: string) {}, set download(_value: string) {} }),
    };
    const fetchImpl = jest.fn(async (url: string) => {
      if (url.includes("TSS_Vendor")) return jsonResponse({ value: [{ Id: 7, VendorID: "", VendorName: "" }] });
      return jsonResponse({ value: [] });
    });

    try {
      const result = await inspector.inspectEmptyVendorReferences({
        fetchImpl,
        origin: "https://ctinhn.sharepoint.com",
        consoleImpl: { table: jest.fn(), log: jest.fn() },
        download: true,
      });
      expect(clicked).toBe(true);
      expect(JSON.parse(serialized)).toEqual(result);
    } finally {
      (global as any).Blob = originalBlob;
      (global as any).document = originalDocument;
      (global as any).URL = originalUrl;
    }
  });
});
