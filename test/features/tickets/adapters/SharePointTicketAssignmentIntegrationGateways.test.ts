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
  ticketType: "Incident",
  severityCode: "SVRT-15",
  severityLevel: "15",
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
    const renderer = { render: jest.fn().mockResolvedValue({ subject: "Assigned", body: "NO_DYNAMIC_TEMPLATE_BODY" }) };
    const sender = { sendEmail: jest.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false) };
    const gateway = arrange(renderer, sender);

    await expect(gateway.notify({ ticketId: 3007, type: "Assigned", actorId: "lead@ctin.vn" }))
      .rejects.toThrow("minhnv@ctin.vn");

    expect(sender.sendEmail).toHaveBeenCalledTimes(2);
    expect(sender.sendEmail.mock.calls[0][0].subject).toBe("Assigned");
    expect(sender.sendEmail.mock.calls[0][0].emailContent).toBe("NO_DYNAMIC_TEMPLATE_BODY");
    expect(sender.sendEmail.mock.calls[0][0]).toEqual(expect.objectContaining({
      ticketId: 3007,
      ticketCode: "TSS-TEST-3007",
    }));
    expect(renderer.render).toHaveBeenCalledWith(expect.objectContaining({
      variables: expect.objectContaining({
        Status: "Đã phân công",
        SeverityCode: "Mức độ 15",
        TicketType: "Sự cố",
      }),
    }));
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

  it("decodes SharePoint entities in the ticket description before rendering the assignment email", async () => {
    const renderer = { render: jest.fn().mockResolvedValue({ subject: "Assigned", body: "Body" }) };
    const sender = { sendEmail: jest.fn().mockResolvedValue(true) };
    const gateway = arrange(renderer, sender);
    gateway.tickets.getById.mockResolvedValue({
      ...ticket,
      description: [
        "Người yêu cầu&#58; tester03",
        "Đơn vị&amp;#58; Phòng CNTT",
        "Thời điểm phát sinh&#58; 21/09/2026 13&#58;53",
      ].join("\n"),
    });

    await gateway.notify({ ticketId: 3007, type: "Assigned", actorId: "lead@ctin.vn" });

    expect(renderer.render).toHaveBeenCalledWith(expect.objectContaining({
      variables: expect.objectContaining({
        IssueDescription: [
          "Người yêu cầu: tester03",
          "Đơn vị: Phòng CNTT",
          "Thời điểm phát sinh: 21/09/2026 13:53",
        ].join("\n"),
      }),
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
  it("writes both live required Person fields through the form contract", async () => {
    const repository = new SharePointTicketParticipantRepository(context) as any;
    repository.ensureUser = jest.fn().mockResolvedValue(27);
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] });
    repository.ticketLookupFormValue = jest.fn().mockResolvedValue("101;#Test ticket");
    const addWithFormValues = jest.spyOn(repository, "addWithFormValues").mockResolvedValue(undefined);

    await repository.add({
      ticketId: 101,
      participantLogin: "support@ctin.vn",
      role: "Collaborator",
    });

    expect(addWithFormValues).toHaveBeenCalledWith("TSS_TicketParticipants", [
      { FieldName: "Title", FieldValue: "101:27:Collaborator" },
      { FieldName: "TicketId", FieldValue: "101;#Test ticket" },
      {
        FieldName: "Participant",
        FieldValue: "[{\"Key\":\"i:0#.f|membership|support@ctin.vn\",\"DisplayText\":\"support@ctin.vn\"}]",
      },
      {
        FieldName: "ParticipantId",
        FieldValue: "[{\"Key\":\"i:0#.f|membership|support@ctin.vn\",\"DisplayText\":\"support@ctin.vn\"}]",
      },
      { FieldName: "Role", FieldValue: "Collaborator" },
      { FieldName: "IsActive", FieldValue: "1" },
      { FieldName: "ParticipantKey", FieldValue: "101:27:Collaborator" },
    ]);
  });

  it("backfills both Person fields through the form contract when reactivating a row", async () => {
    const repository = new SharePointTicketParticipantRepository(context) as any;
    repository.ensureUser = jest.fn().mockResolvedValue(27);
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [{ Id: 9, IsActive: false }] });
    const updateWithFormValues = jest.spyOn(repository, "updateWithFormValues").mockResolvedValue(undefined);

    await repository.add({
      ticketId: 101,
      participantLogin: "support@ctin.vn",
      role: "Collaborator",
    });

    expect(updateWithFormValues).toHaveBeenCalledWith("TSS_TicketParticipants", 9, [
      { FieldName: "Title", FieldValue: "101:27:Collaborator" },
      {
        FieldName: "Participant",
        FieldValue: "[{\"Key\":\"i:0#.f|membership|support@ctin.vn\",\"DisplayText\":\"support@ctin.vn\"}]",
      },
      {
        FieldName: "ParticipantId",
        FieldValue: "[{\"Key\":\"i:0#.f|membership|support@ctin.vn\",\"DisplayText\":\"support@ctin.vn\"}]",
      },
      { FieldName: "IsActive", FieldValue: "1" },
    ]);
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
    repository.ticketLookupFormValue = jest.fn().mockResolvedValue("101;#Test ticket");
    jest.spyOn(repository, "addWithFormValues").mockResolvedValue(undefined);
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
    repository.ticketLookupFormValue = jest.fn().mockResolvedValue("101;#Test ticket");
    jest.spyOn(repository, "addWithFormValues").mockResolvedValue(undefined);
    jest.spyOn(repository, "getAllItems").mockResolvedValue([
      { Id: 9, Role: "Assignee", IsActive: true, ParticipantId: { EMail: "engineer@ctin.vn" } },
    ]);

    await expect(repository.synchronizeAssignment({
      ticketId: 101,
      primaryAssigneeLogin: "engineer@ctin.vn",
      collaboratorLogins: ["support@ctin.vn"],
    })).rejects.toThrow("participant synchronization read-back failed");
  });

  it("uses a form endpoint payload instead of the ambiguous ParticipantId primitive", async () => {
    const post = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: jest.fn().mockResolvedValue(JSON.stringify({
        value: [
          { FieldName: "Title", FieldValue: "101:27:Collaborator", HasException: false },
          { FieldName: "Id", FieldValue: "12", HasException: false },
        ],
      })),
    });
    const repository = new SharePointTicketParticipantRepository({
      pageContext: { web: { absoluteUrl: "https://contoso.sharepoint.com/sites/TestSite" } },
      spHttpClient: { post } as any,
    } as any) as any;
    repository.listRootUrl = jest.fn().mockResolvedValue("https://contoso.sharepoint.com/sites/TestSite/Lists/TSS_TicketParticipants");
    repository.webAbsoluteUrl = "https://contoso.sharepoint.com/sites/TestSite";
    repository.sanitizeListTitle = (value: string) => value;

    await repository.addWithFormValues("TSS_TicketParticipants", [
      { FieldName: "Participant", FieldValue: "[{\"Key\":\"i:0#.f|membership|support@ctin.vn\"}]" },
      { FieldName: "ParticipantId", FieldValue: "[{\"Key\":\"i:0#.f|membership|support@ctin.vn\"}]" },
    ]);

    const body = JSON.parse(post.mock.calls[0][2].body);
    expect(body.formValues).toEqual(expect.arrayContaining([
      expect.objectContaining({ FieldName: "Participant" }),
      expect.objectContaining({ FieldName: "ParticipantId" }),
    ]));
    expect(body).not.toHaveProperty("ParticipantIdId");
    expect(body.formValues.every((item: any) => !Object.prototype.hasOwnProperty.call(item, "__metadata"))).toBe(true);
    expect(body.formValues.find((item: any) => item.FieldName === "ParticipantId").FieldValue).toContain("Key");
  });
});
