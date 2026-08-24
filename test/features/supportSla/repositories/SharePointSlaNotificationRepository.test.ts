import {
  SharePointSlaNotificationRepository,
  type ISlaNotificationOutboxRecord,
} from "@features/supportSla";

const record = (): ISlaNotificationOutboxRecord => ({
  idempotencyKey: "sla:1:2:3:response:L1:Email",
  ticketSlaId: 11,
  ticketId: 10,
  ticketCode: "TSS-10",
  projectId: 12,
  policyId: 13,
  policyVersion: 2,
  warningRuleId: 14,
  target: "response",
  action: "L1",
  channel: "Email",
  recipients: ["lead@example.test"],
  status: "Pending",
  retryCount: 0,
  maxRetries: 5,
  nextAttemptAt: new Date("2026-07-30T00:00:00.000Z"),
  createdAt: new Date("2026-07-30T00:00:00.000Z"),
  updatedAt: new Date("2026-07-30T00:00:00.000Z"),
});

describe("SharePointSlaNotificationRepository", () => {
  it("writes the SLA contract and uses a unique idempotency lookup before append", async () => {
    const repository = new SharePointSlaNotificationRepository({} as never);
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] });
    const add = jest.spyOn(repository, "addItem").mockResolvedValue({ Id: 25 });

    await expect(repository.appendIfAbsent(record())).resolves.toMatchObject({ created: true, record: { id: 25 } });
    expect(add).toHaveBeenCalledWith("TSS_NotificationLogs", expect.objectContaining({
      SourceModule: "SLA", IdempotencyKey: record().idempotencyKey,
      TicketIdId: 10, TicketSLAIdId: 11, ProjectIdId: 12,
      SLADefinitionIdId: 13, WarningRuleIdId: 14,
      ActionType: "L1", Status: "Pending",
      RecipientsJson: JSON.stringify(["lead@example.test"]),
    }));
  });

  it("uses the SourceModule, Status and NextAttemptAt indexes for a bounded due query", async () => {
    const repository = new SharePointSlaNotificationRepository({} as never);
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] });

    await repository.getDue(new Date("2026-07-30T01:00:00.000Z"), 100);

    expect(getItems).toHaveBeenCalledWith("TSS_NotificationLogs", expect.objectContaining({
      filter: expect.stringContaining("SourceModule eq 'SLA' and (Status eq 'Pending' or Status eq 'Failed' or Status eq 'Processing') and NextAttemptAt le '2026-07-30T01:00:00.000Z'"),
      top: 100,
      orderBy: [{ field: "NextAttemptAt", ascending: true }, { field: "Id", ascending: true }],
    }));
  });

  it("loads only SLA notification logs", async () => {
    const repository = new SharePointSlaNotificationRepository({} as never);
    const getAllItems = jest.spyOn(repository, "getAllItems").mockResolvedValue([]);

    await repository.getAll();

    expect(getAllItems).toHaveBeenCalledWith("TSS_NotificationLogs", expect.objectContaining({
      filter: "SourceModule eq 'SLA'",
      top: 200,
    }));
  });

  it("maps a notification when SharePoint returns only the lookup ID", async () => {
    const repository = new SharePointSlaNotificationRepository({} as never);
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({ items: [{
      Id: 101,
      TicketIdId: 10,
      IdempotencyKey: record().idempotencyKey,
      Target: "response",
      ActionType: "L1",
      Channel: "Email",
      RecipientsJson: JSON.stringify(record().recipients),
      Status: "Pending",
      RetryCount: 0,
      MaxRetries: 5,
      NextAttemptAt: "2026-07-30T00:00:00.000Z",
      Created: "2026-07-30T00:00:00.000Z",
      Modified: "2026-07-30T00:00:00.000Z",
    }] });

    await expect(repository.getDue(new Date("2026-07-30T01:00:00.000Z"), 1)).resolves.toMatchObject([
      { id: 101, ticketId: 10 },
    ]);
    expect(getItems).toHaveBeenCalled();
  });

  it("ignores a stale next-attempt date after SharePoint reports the notification as sent", async () => {
    const repository = new SharePointSlaNotificationRepository({} as never);
    jest.spyOn(repository, "getAllItems").mockResolvedValue([{
      Id: 101,
      TicketIdId: 10,
      IdempotencyKey: record().idempotencyKey,
      Target: "response",
      ActionType: "L1",
      Channel: "Email",
      RecipientsJson: JSON.stringify(record().recipients),
      Status: "Sent",
      RetryCount: 0,
      MaxRetries: 5,
      NextAttemptAt: "2026-07-30T00:00:00.000Z",
      SentAt: "2026-07-30T01:00:00.000Z",
      Created: "2026-07-30T00:00:00.000Z",
      Modified: "2026-07-30T01:00:00.000Z",
    }]);

    await expect(repository.getAll()).resolves.toMatchObject([{
      status: "Sent",
      nextAttemptAt: undefined,
      sentAt: new Date("2026-07-30T01:00:00.000Z"),
    }]);
  });

  it("warns once per invalid SLA notification log id", async () => {
    const repository = new SharePointSlaNotificationRepository({} as never);
    const invalidItem = { Id: 99, SourceModule: "SLA" };
    jest.spyOn(repository, "getAllItems").mockResolvedValue([invalidItem]);
    const warning = jest.spyOn(console, "warn").mockImplementation(() => undefined);

    await repository.getAll();
    await repository.getAll();

    expect(warning).toHaveBeenCalledTimes(1);
    warning.mockRestore();
  });

  it("skips a malformed notification row without blocking the due queue", async () => {
    const repository = new SharePointSlaNotificationRepository({} as never);
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [{ Id: 1, SourceModule: "SLA", RecipientsJson: "not-json" }] });

    await expect(repository.getDue(new Date("2026-07-30T01:00:00.000Z"), 1)).resolves.toEqual([]);
  });

  it("clears retry fields with null after a notification is sent", async () => {
    const repository = new SharePointSlaNotificationRepository({} as never);
    const update = jest.spyOn(repository, "updateItem").mockResolvedValue({});

    await repository.save({
      ...record(),
      id: 101,
      status: "Sent",
      nextAttemptAt: undefined,
      sentAt: new Date("2026-07-30T01:00:00.000Z"),
      lastError: undefined,
    });

    expect(update).toHaveBeenCalledWith("TSS_NotificationLogs", 101, expect.objectContaining({
      Status: "Sent",
      NextAttemptAt: null,
      SentAt: "2026-07-30T01:00:00.000Z",
      LastError: null,
    }));
  });
});
