// eslint-disable-next-line @typescript-eslint/no-var-requires
const inspector = require("../../../../.docs/knowledge/sharepoint/RMA/inspect-rma-eligible-devices.js");

const jsonResponse = (value: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => JSON.stringify(value),
});

describe("RMA eligible device inspector", () => {
  it("reports eligible Ticket/Device pairs and rejection reasons using GET requests only", async () => {
    const fetchImpl = jest.fn(async (url: string) => {
      if (url.includes("TSS_Tickets")) return jsonResponse({ value: [
        { Id: 1, TicketCode: "TKT-OK", TicketType: "Incident", Status: "InProgress", CustomerId: { Id: 10 }, ProjectId: { Id: 100 }, DeviceId: { Id: 1000 } },
        { Id: 2, TicketCode: "TKT-SW", TicketType: "Software", Status: "InProgress", CustomerId: { Id: 10 }, ProjectId: { Id: 100 } },
        { Id: 3, TicketCode: "TKT-CLOSED", TicketType: "Incident", Status: "Closed", CustomerId: { Id: 10 }, ProjectId: { Id: 100 } },
      ] });
      if (url.includes("TSS_Projects")) return jsonResponse({ value: [
        { Id: 100, ProjectCode: "PRJ-01", ProjectName: "Dự án 01", CustomerId: { Id: 10 }, DeviceId: [{ Id: 1000 }, { Id: 1001 }, { Id: 1002 }] },
      ] });
      if (url.includes("TSS_Devices")) return jsonResponse({ value: [
        { Id: 1000, DeviceCode: "DEV-OK", DeviceName: "Thiết bị đủ điều kiện", SerialNumberNormalized: "SERIAL-OK", Status: "Đang hoạt động", VendorId: { Id: 50, VendorID: "CISCO", VendorName: "Cisco" } },
        { Id: 1001, DeviceCode: "DEV-BUSY", DeviceName: "Thiết bị đã có RMA", SerialNumberNormalized: "SERIAL-BUSY", Status: "Operating", VendorId: { Id: 50, VendorID: "CISCO", VendorName: "Cisco" } },
        { Id: 1002, DeviceCode: "DEV-NO-SERIAL", DeviceName: "Thiết bị thiếu serial", SerialNumberNormalized: "", Status: "Operating", VendorId: { Id: 50, VendorID: "CISCO", VendorName: "Cisco" } },
      ] });
      if (url.includes("TSS_Vendor")) return jsonResponse({ value: [
        { Id: 50, VendorID: "CISCO", VendorName: "Cisco", IsActive: true },
      ] });
      if (url.includes("TSS_RMACases")) return jsonResponse({ value: [
        { Id: 900, Status: "VendorProcessing", ActiveDeviceKey: "DEVICE:1001", OldDeviceId: { Id: 1001 } },
      ] });
      throw new Error(`Unexpected URL: ${url}`);
    });

    const report = await inspector.inspectRmaEligibleDevices({
      fetchImpl,
      origin: "https://ctinhn.sharepoint.com",
      consoleImpl: { table: jest.fn(), log: jest.fn(), warn: jest.fn() },
    });

    expect(report.siteUrl).toBe("https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat");
    expect(report.eligible).toEqual([expect.objectContaining({
      ticketCode: "TKT-OK",
      deviceCode: "DEV-OK",
      vendorName: "Cisco",
      result: "ELIGIBLE",
    })]);
    expect(report.rejected).toEqual(expect.arrayContaining([
      expect.objectContaining({ ticketCode: "TKT-SW", reasonCode: "RMA_TICKET_TYPE_NOT_SUPPORTED" }),
      expect.objectContaining({ ticketCode: "TKT-CLOSED", reasonCode: "RMA_TICKET_TERMINAL" }),
      expect.objectContaining({ ticketCode: "TKT-OK", deviceCode: "DEV-BUSY", reasonCode: "RMA_ACTIVE_CASE_EXISTS" }),
      expect.objectContaining({ ticketCode: "TKT-OK", deviceCode: "DEV-NO-SERIAL", reasonCode: "RMA_REQUIRED_FIELD_MISSING" }),
    ]));
    const calls = fetchImpl.mock.calls as unknown as Array<[string, RequestInit]>;
    expect(calls).toHaveLength(5);
    expect(calls.every(([, init]) => init.method === "GET")).toBe(true);
  });

  it("follows SharePoint paging and rejects devices whose vendor is inactive", async () => {
    const fetchImpl = jest.fn(async (url: string) => {
      if (url.includes("TSS_Tickets")) return jsonResponse({
        value: [{ Id: 1, TicketCode: "TKT-01", TicketType: "Incident", Status: "Assigned", CustomerId: { Id: 10 }, ProjectId: { Id: 100 } }],
        "@odata.nextLink": "https://ctinhn.sharepoint.com/sites/TestSite/next-ticket-page",
      });
      if (url.includes("next-ticket-page")) return jsonResponse({ value: [] });
      if (url.includes("TSS_Projects")) return jsonResponse({ value: [{ Id: 100, ProjectCode: "PRJ", CustomerId: { Id: 10 }, DeviceId: [{ Id: 1000 }] }] });
      if (url.includes("TSS_Devices")) return jsonResponse({ value: [{ Id: 1000, DeviceCode: "DEV", SerialNumberNormalized: "SERIAL", Status: "Operating", VendorId: { Id: 50, VendorID: "OLD", VendorName: "Inactive" } }] });
      if (url.includes("TSS_Vendor")) return jsonResponse({ value: [] });
      if (url.includes("TSS_RMACases")) return jsonResponse({ value: [] });
      throw new Error(`Unexpected URL: ${url}`);
    });

    const report = await inspector.inspectRmaEligibleDevices({
      fetchImpl,
      origin: "https://ctinhn.sharepoint.com",
      consoleImpl: { table: jest.fn(), log: jest.fn(), warn: jest.fn() },
    });

    expect(report.eligible).toEqual([]);
    expect(report.rejected).toContainEqual(expect.objectContaining({
      deviceCode: "DEV",
      reasonCode: "RMA_VENDOR_INACTIVE_OR_MISSING",
    }));
    expect(fetchImpl.mock.calls.some(([url]) => String(url).includes("next-ticket-page"))).toBe(true);
  });

  it("refuses to run outside the CTIN SharePoint tenant", async () => {
    await expect(inspector.inspectRmaEligibleDevices({
      fetchImpl: jest.fn(),
      origin: "https://example.com",
      consoleImpl: { table: jest.fn(), log: jest.fn(), warn: jest.fn() },
    })).rejects.toThrow("RMA_ELIGIBILITY_INSPECTION_WRONG_ORIGIN");
  });
});
