import { SharePointTicketAssignmentEligibilityGateway } from "@features/tickets/adapters/sharepointAdapter/SharePointTicketAssignmentEligibilityGateway";

describe("SharePointTicketAssignmentEligibilityGateway", () => {
  const createGateway = () => new SharePointTicketAssignmentEligibilityGateway({} as any);

  it("uses only Team, TeamMember and active Employee data for command eligibility", async () => {
    const gateway = createGateway() as any;
    gateway.getItems = jest.fn().mockResolvedValue({ items: [{ Id: 7, IsActive: true }] });
    gateway.getAllItems = jest.fn()
      .mockResolvedValueOnce([{ EmployeeId: { EMail: "agent@ctin.vn" } }])
      .mockResolvedValueOnce([{ Email: "agent@ctin.vn", IsTssActive: true }]);

    await expect(gateway.validate({ teamId: 7, assigneeId: "agent@ctin.vn", collaboratorIds: [] }))
      .resolves.toEqual({ allowed: true });
    expect(gateway.getItems).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ filter: "Id eq 7 and IsActive eq 1" }));
    expect(gateway.getAllItems).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(gateway.getAllItems.mock.calls)).not.toContain("TSS_Tickets");
    expect(JSON.stringify(gateway.getAllItems.mock.calls)).not.toContain("TSS_TicketSLA");
  });

  it("denies a Team member whose TSS employee record is inactive", async () => {
    const gateway = createGateway() as any;
    gateway.getItems = jest.fn().mockResolvedValue({ items: [{ Id: 7, IsActive: true }] });
    gateway.getAllItems = jest.fn()
      .mockResolvedValueOnce([{ EmployeeId: { EMail: "agent@ctin.vn" } }])
      .mockResolvedValueOnce([{ Email: "agent@ctin.vn", IsTssActive: false }]);

    await expect(gateway.validate({ teamId: 7, assigneeId: "agent@ctin.vn", collaboratorIds: [] }))
      .resolves.toMatchObject({ allowed: false });
  });
});
