import { SharePointTicketNotificationGateway } from "@features/tickets/adapters/sharepointAdapter/SharePointTicketNotificationGateway";
import { SharePointTicketTeamVisibilityGateway } from "@features/tickets/adapters/sharepointAdapter/SharePointTicketTeamVisibilityGateway";

const context = {
  pageContext: { web: { absoluteUrl: "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat" } },
  spHttpClient: {},
} as any;

const ticket = {
  id: 3007,
  ticketCode: "TSS-TEST-3007",
  version: "7",
  status: "Assigned",
  subject: "Test assignment notification",
  description: "Test",
  requesterEmail: "requester@ctin.vn",
  assignedTeamId: 37,
  primaryAssigneeId: "tester02@ctin.vn",
} as any;

describe("SharePointTicketTeamVisibilityGateway", () => {
  it("grants only an allowed role belonging to an active employee and active team", async () => {
    const gateway = new SharePointTicketTeamVisibilityGateway(context) as any;
    jest.spyOn(gateway, "memberRows").mockResolvedValue([
      { TeamId: { Id: 37 }, MemberRole: "Member" },
      { TeamId: { Id: 38 }, MemberRole: "Observer" },
    ]);
    jest.spyOn(gateway, "activeEmployees").mockResolvedValue([
      { Email: "tester02@ctin.vn", IsTssActive: true },
    ]);
    jest.spyOn(gateway, "activeTeamIds").mockImplementation(async (ids: readonly number[]) => ids);

    await expect(gateway.listActiveTeamIdsForUser(" Tester02@ctin.vn ")).resolves.toEqual([37]);
    expect(gateway.activeTeamIds).toHaveBeenCalledWith([37]);
  });

  it("denies membership when the employee is inactive", async () => {
    const gateway = new SharePointTicketTeamVisibilityGateway(context) as any;
    jest.spyOn(gateway, "memberRows").mockResolvedValue([
      { TeamId: { Id: 37 }, MemberRole: "Member" },
    ]);
    jest.spyOn(gateway, "activeEmployees").mockResolvedValue([]);
    jest.spyOn(gateway, "activeTeamIds");

    await expect(gateway.listActiveTeamIdsForUser("tester02@ctin.vn")).resolves.toEqual([]);
    expect(gateway.activeTeamIds).not.toHaveBeenCalled();
  });
});

describe("SharePointTicketNotificationGateway", () => {
  const recipients = [
    { email: "tester02@ctin.vn", displayName: "Tester 02", role: "Member" },
    { email: "minhnv@ctin.vn", displayName: "Minh NV", role: "PrimaryLeader" },
  ];

  const arrange = (renderer?: { render: jest.Mock }, sender?: { sendEmail: jest.Mock }): any => {
    const gateway = new SharePointTicketNotificationGateway(context, renderer as any, sender as any) as any;
    jest.spyOn(gateway.tickets, "getById").mockResolvedValue(ticket);
    jest.spyOn(gateway, "resolveAssignmentRecipients").mockResolvedValue(recipients);
    jest.spyOn(gateway, "getAllItems").mockResolvedValue([]);
    jest.spyOn(gateway, "addItem")
      .mockResolvedValueOnce({ Id: 901 })
      .mockResolvedValueOnce({ Id: 902 });
    jest.spyOn(gateway, "updateItem").mockResolvedValue({});
    return gateway;
  };

  it("creates one recipient-specific Pending log before rendering and marks both logs Failed when Progress is unavailable", async () => {
    const renderer = { render: jest.fn().mockRejectedValue(new Error("Progress template was not found")) };
    const sender = { sendEmail: jest.fn() };
    const gateway = arrange(renderer, sender);

    await expect(gateway.notify({ ticketId: 3007, type: "Assigned", actorId: "lead@ctin.vn" }))
      .rejects.toThrow("Assignment email template failed");

    expect(gateway.addItem).toHaveBeenCalledTimes(2);
    expect(gateway.addItem.mock.calls[0][1]).toEqual(expect.objectContaining({
      Status: "Pending",
      RecipientsJson: JSON.stringify([recipients[0]]),
    }));
    expect(gateway.addItem.mock.calls[1][1]).toEqual(expect.objectContaining({
      Status: "Pending",
      RecipientsJson: JSON.stringify([recipients[1]]),
    }));
    expect(gateway.updateItem).toHaveBeenCalledWith("TSS_NotificationLogs", 901, expect.objectContaining({ Status: "Failed", RetryCount: 1 }));
    expect(gateway.updateItem).toHaveBeenCalledWith("TSS_NotificationLogs", 902, expect.objectContaining({ Status: "Failed", RetryCount: 1 }));
    expect(sender.sendEmail).not.toHaveBeenCalled();
  });

  it("attempts every recipient and records Sent or Failed independently", async () => {
    const renderer = { render: jest.fn().mockResolvedValue({ subject: "Assigned", body: "Body" }) };
    const sender = { sendEmail: jest.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false) };
    const gateway = arrange(renderer, sender);

    await expect(gateway.notify({ ticketId: 3007, type: "Assigned", actorId: "lead@ctin.vn" }))
      .rejects.toThrow("minhnv@ctin.vn");

    expect(sender.sendEmail).toHaveBeenCalledTimes(2);
    expect(gateway.updateItem).toHaveBeenCalledWith("TSS_NotificationLogs", 901, expect.objectContaining({ Status: "Sent" }));
    expect(gateway.updateItem).toHaveBeenCalledWith("TSS_NotificationLogs", 902, expect.objectContaining({ Status: "Failed", RetryCount: 1 }));
  });

  it("does not render or resend an idempotency key already marked Sent", async () => {
    const renderer = { render: jest.fn() };
    const sender = { sendEmail: jest.fn() };
    const gateway = arrange(renderer, sender);
    gateway.getAllItems.mockResolvedValue([
      { Id: 901, Status: "Sent", RetryCount: 0 },
    ]);

    await gateway.notify({ ticketId: 3007, type: "Assigned", actorId: "lead@ctin.vn" });

    expect(gateway.addItem).not.toHaveBeenCalled();
    expect(renderer.render).not.toHaveBeenCalled();
    expect(sender.sendEmail).not.toHaveBeenCalled();
  });
});
