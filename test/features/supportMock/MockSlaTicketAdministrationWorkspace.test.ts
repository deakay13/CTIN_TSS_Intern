import {
  MockSlaAdministrationDataSource,
  MockSlaTicketAdministrationWorkspace,
} from "@features/supportMock";

describe("MockSlaTicketAdministrationWorkspace", () => {
  it("keeps Ticket/ADM/MDM mock while using live SLA catalogs", async () => {
    const mockSource = new MockSlaAdministrationDataSource();
    const policies = {
      getAll: jest.fn().mockResolvedValue([{ id: 41 }]),
      publish: jest.fn(),
      archive: jest.fn(),
    } as never;
    const mappings = {
      getAll: jest.fn().mockResolvedValue([{ id: 51 }]),
      save: jest.fn(),
    } as never;
    const workspace = new MockSlaTicketAdministrationWorkspace(
      mockSource,
      policies,
      mappings,
    );

    const [ticket, catalog, recipients] = await Promise.all([
      workspace.load(),
      workspace.getRecalculationCatalog(),
      workspace.getNotificationRecipients(1, ["TeamLead"]),
    ]);

    expect(ticket.snapshot.ticketCode).toBe("TSS-202607-1001");
    expect(catalog.policies).toEqual([{ id: 41 }]);
    expect(catalog.mappings).toEqual([{ id: 51 }]);
    expect(recipients.targets.TeamLead).toEqual(["teamlead@example.test"]);
  });
});
