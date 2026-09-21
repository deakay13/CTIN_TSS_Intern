import { SharePointTicketCatalogGateway } from "@features/tickets/adapters/sharepointAdapter/SharePointTicketCatalogGateway";
jest.mock("@config/EnvConfig", () => ({ ENV_TSS_PROJECT_PO_DEVICES_LIST_TITLE: "TSS_ProjectPODevices" }));

describe("Ticket contextual support-period gateway", () => {
  it("reads direct project relations including PO-null and date-null rows", async () => {
    const gateway = Object.create(SharePointTicketCatalogGateway.prototype) as SharePointTicketCatalogGateway;
    const getAllItems = jest.fn().mockResolvedValue([
      { Id: 1, DeviceId: { Id: 99 }, ProjectPOId: null, SupportStartAt: null, SupportEndAt: null, IsActive: true },
      { Id: 2, DeviceId: { Id: 99 }, ProjectPOId: { POCode: "PO2" }, SupportEndAt: "2024-01-01", IsActive: true },
      { Id: 3, DeviceId: { Id: 99 }, IsActive: false },
    ]);
    Object.assign(gateway, { getAllItems });
    const periods = await gateway.getDeviceSupportPeriods(10);
    expect(getAllItems).toHaveBeenCalledWith("TSS_ProjectPODevices", expect.objectContaining({ filter: "ProjectId/Id eq 10", expand: ["ProjectId", "DeviceId", "ProjectPOId"], top: 500 }));
    expect(periods).toHaveLength(2);
    expect(periods[0]).toMatchObject({ id: 1, deviceId: 99, startAt: null, endAt: null });
    expect(periods[1].endAt).toBe("2024-01-01");
  });
});
