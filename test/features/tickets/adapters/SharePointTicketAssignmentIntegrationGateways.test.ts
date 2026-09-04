import { SharePointTicketNotificationGateway } from "@features/tickets/adapters/sharepointAdapter/SharePointTicketNotificationGateway";
import { SharePointTicketTeamVisibilityGateway } from "@features/tickets/adapters/sharepointAdapter/SharePointTicketTeamVisibilityGateway";
import SharePointTicketParticipantRepository from "@features/tickets/adapters/sharepointAdapter/SharePointTicketParticipantRepository";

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
  it("maps the live SharePoint Leader choice to the TKT PrimaryLeader role", async () => {
    const gateway = new SharePointTicketTeamVisibilityGateway(context) as any;
    jest.spyOn(gateway, "activeTeamIds").mockResolvedValue([37]);
    const memberRows = jest.spyOn(gateway, "memberRows").mockResolvedValue([
      { EmployeeId: { EMail: "minhnv@ctin.vn", Title: "Legacy title" }, MemberRole: "Leader" },
    ]);
    jest.spyOn(gateway, "activeEmployees").mockResolvedValue([
      { Email: "minhnv@ctin.vn", Title: "Minh NV", IsTssActive: true },
    ]);

    await expect(gateway.listActiveRecipients(37)).resolves.toEqual([
      { email: "minhnv@ctin.vn", displayName: "Minh NV", role: "PrimaryLeader" },
    ]);
    expect(memberRows).toHaveBeenCalledWith(expect.stringContaining("MemberRole eq 'Leader'"));
    expect(memberRows).toHaveBeenCalledWith(expect.stringContaining("MemberRole eq 'PrimaryLeader'"));
    expect(gateway.activeEmployees).toHaveBeenCalledWith(["minhnv@ctin.vn"]);
  });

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
    jest.spyOn(gateway, "getItems").mockResolvedValue({ items: [] });
    jest.spyOn(gateway, "getAllItems").mockResolvedValue([]);
    jest.spyOn(gateway, "addItem")
      .mockResolvedValueOnce({ Id: 901 })
      .mockResolvedValueOnce({ Id: 902 });
    jest.spyOn(gateway, "updateItem").mockResolvedValue({});
    return gateway;
  };

  it("notifies team, assignee and collaborator but excludes an Approver participant", async () => {
    const gateway = new SharePointTicketNotificationGateway(context) as any;
    jest.spyOn(gateway.teams, "listActiveRecipients").mockResolvedValue([recipients[1]]);
    jest.spyOn(gateway.participants, "list").mockResolvedValue([
      { id: 1, login: "tester02@ctin.vn", role: "Assignee", isActive: true },
      { id: 2, login: "collaborator@ctin.vn", role: "Collaborator", isActive: true },
      { id: 3, login: "approver@ctin.vn", role: "Approver", isActive: true },
    ]);

    await expect(gateway.resolveAssignmentRecipients(ticket)).resolves.toEqual([
      recipients[1],
      { email: "tester02@ctin.vn", displayName: "tester02@ctin.vn", role: "Assignee" },
      { email: "collaborator@ctin.vn", displayName: "collaborator@ctin.vn", role: "Collaborator" },
    ]);
  });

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

  it("supplies the cached TSS assignee phone to the Progress template", async () => {
    const renderer = { render: jest.fn().mockResolvedValue({ subject: "Assigned", body: "Body" }) };
    const sender = { sendEmail: jest.fn().mockResolvedValue(true) };
    const gateway = arrange(renderer, sender);
    gateway.getItems.mockResolvedValue({
      items: [{ Email: "tester02@ctin.vn", Phone: "0901000000" }],
    });

    await gateway.notify({ ticketId: 3007, type: "Assigned", actorId: "lead@ctin.vn" });

    expect(renderer.render).toHaveBeenCalledWith(expect.objectContaining({
      variables: expect.objectContaining({ AssigneePhone: "0901000000" }),
    }));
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

  it("retries an existing Failed log without creating or duplicating a notification", async () => {
    const renderer = { render: jest.fn().mockResolvedValue({ subject: "Assigned", body: "Body" }) };
    const sender = { sendEmail: jest.fn().mockResolvedValue(true) };
    const gateway = arrange(renderer, sender);
    gateway.resolveAssignmentRecipients.mockResolvedValue([recipients[0]]);
    gateway.getAllItems.mockResolvedValue([{ Id: 901, Status: "Failed", RetryCount: 2 }]);

    await gateway.notify({ ticketId: 3007, type: "Assigned", actorId: "lead@ctin.vn" });

    expect(gateway.addItem).not.toHaveBeenCalled();
    expect(gateway.updateItem).toHaveBeenNthCalledWith(
      1,
      "TSS_NotificationLogs",
      901,
      expect.objectContaining({ Status: "Pending", LastError: null }),
    );
    expect(sender.sendEmail).toHaveBeenCalledTimes(1);
    expect(gateway.updateItem).toHaveBeenLastCalledWith(
      "TSS_NotificationLogs",
      901,
      expect.objectContaining({ Status: "Sent", LastError: null }),
    );
  });
});

describe("SharePointTicketParticipantRepository", () => {
  it("writes both live required Person fields when adding a participant", async () => {
    const repository = new SharePointTicketParticipantRepository(context) as any;
    repository.ensureUser = jest.fn().mockResolvedValue(27);
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] });
    const addItem = jest.spyOn(repository, "addItem").mockResolvedValue({ Id: 1 });

    await repository.add({
      ticketId: 101,
      participantLogin: "support@ctin.vn",
      role: "Collaborator",
    });

    expect(addItem).toHaveBeenCalledWith("TSS_TicketParticipants", {
      Title: "101:27:Collaborator",
      TicketIdId: 101,
      ParticipantId: 27,
      ParticipantIdId: 27,
      Role: "Collaborator",
      IsActive: true,
      ParticipantKey: "101:27:Collaborator",
    });
  });

  it("backfills both Person fields when reactivating an existing participant row", async () => {
    const repository = new SharePointTicketParticipantRepository(context) as any;
    repository.ensureUser = jest.fn().mockResolvedValue(27);
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [{ Id: 9, IsActive: false }] });
    const updateItem = jest.spyOn(repository, "updateItem").mockResolvedValue({});

    await repository.add({
      ticketId: 101,
      participantLogin: "support@ctin.vn",
      role: "Collaborator",
    });

    expect(updateItem).toHaveBeenCalledWith("TSS_TicketParticipants", 9, {
      Title: "101:27:Collaborator",
      ParticipantId: 27,
      ParticipantIdId: 27,
      IsActive: true,
    });
  });

  it("reads back the exact active assignee and collaborator set after synchronization", async () => {
    const repository = new SharePointTicketParticipantRepository(context) as any;
    repository.ensureUser = jest.fn()
      .mockResolvedValueOnce(27)
      .mockResolvedValueOnce(30);
    jest.spyOn(repository, "getItems")
      .mockResolvedValueOnce({ items: [{ Id: 8, Role: "Collaborator", IsActive: "true", ParticipantId: { EMail: "old@ctin.vn" } }] })
      .mockResolvedValueOnce({ items: [] })
      .mockResolvedValueOnce({ items: [] });
    jest.spyOn(repository, "addItem").mockResolvedValue({});
    const updateItem = jest.spyOn(repository, "updateItem").mockResolvedValue({});
    jest.spyOn(repository, "getAllItems").mockResolvedValue([
      { Id: 9, Role: "Assignee", IsActive: "1", ParticipantId: { EMail: "engineer@ctin.vn" } },
      { Id: 10, Role: "Collaborator", IsActive: true, ParticipantId: { EMail: "support@ctin.vn" } },
    ]);

    await repository.synchronizeAssignment({
      ticketId: 101,
      primaryAssigneeLogin: "engineer@ctin.vn",
      collaboratorLogins: ["support@ctin.vn"],
    });

    expect(updateItem).toHaveBeenCalledWith("TSS_TicketParticipants", 8, { IsActive: false });
  });

  it("fails synchronization when the persisted participant set is incomplete", async () => {
    const repository = new SharePointTicketParticipantRepository(context) as any;
    repository.ensureUser = jest.fn().mockResolvedValue(27);
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] });
    jest.spyOn(repository, "addItem").mockResolvedValue({});
    jest.spyOn(repository, "getAllItems").mockResolvedValue([
      { Id: 9, Role: "Assignee", IsActive: true, ParticipantId: { EMail: "engineer@ctin.vn" } },
    ]);

    await expect(repository.synchronizeAssignment({
      ticketId: 101,
      primaryAssigneeLogin: "engineer@ctin.vn",
      collaboratorLogins: ["support@ctin.vn"],
    })).rejects.toThrow("participant synchronization read-back failed");
  });
});
