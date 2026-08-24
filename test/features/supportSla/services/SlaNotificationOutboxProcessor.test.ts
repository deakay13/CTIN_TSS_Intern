import {
  InMemorySlaNotificationRepository,
  SlaNotificationOutboxProcessor,
  type ISlaNotificationOutboxRecord,
  type ISlaNotificationTransport,
} from "@features/supportSla";

const asOf = new Date("2026-08-24T03:00:00.000Z");
const record = (): ISlaNotificationOutboxRecord => ({
  idempotencyKey: "99:2.0:10:response:Warn:Email",
  ticketSlaId: 11,
  ticketId: 99,
  ticketCode: "TSS-99",
  projectId: 7,
  policyId: 1,
  policyVersion: 2,
  warningRuleId: 10,
  target: "response",
  action: "Warn",
  channel: "Email",
  recipients: ["agent@example.test"],
  status: "Pending",
  retryCount: 0,
  maxRetries: 5,
  nextAttemptAt: asOf,
  createdAt: asOf,
  updatedAt: asOf,
});

describe("SlaNotificationOutboxProcessor", () => {
  it("claims a due notification before sending and clears its next attempt after success", async () => {
    const repository = new InMemorySlaNotificationRepository();
    await repository.appendIfAbsent(record());
    const transport: ISlaNotificationTransport = { send: jest.fn().mockResolvedValue(undefined) };

    await expect(new SlaNotificationOutboxProcessor().dispatchDue(
      repository,
      transport,
      asOf,
    )).resolves.toEqual({ attempted: 1, sent: 1, failed: 0, deadLettered: 0 });

    expect(transport.send).toHaveBeenCalledWith(expect.objectContaining({ status: "Processing" }));
    await expect(repository.getAll()).resolves.toEqual([
      expect.objectContaining({ status: "Sent", nextAttemptAt: undefined, sentAt: asOf }),
    ]);
  });

  it("allows only one concurrent dispatcher to claim the same ETag", async () => {
    const repository = new InMemorySlaNotificationRepository();
    await repository.appendIfAbsent(record());
    const transport: ISlaNotificationTransport = { send: jest.fn().mockResolvedValue(undefined) };
    const processor = new SlaNotificationOutboxProcessor();

    const results = await Promise.all([
      processor.dispatchDue(repository, transport, asOf),
      processor.dispatchDue(repository, transport, asOf),
    ]);

    expect(results.reduce((sum, result) => sum + result.sent, 0)).toBe(1);
    expect(transport.send).toHaveBeenCalledTimes(1);
  });

  it("dispatches only explicitly selected notification IDs", async () => {
    const repository = new InMemorySlaNotificationRepository();
    const first = await repository.appendIfAbsent(record());
    await repository.appendIfAbsent({ ...record(), idempotencyKey: "100:2.0:10:response:Warn:Email", ticketId: 100 });
    const transport: ISlaNotificationTransport = { send: jest.fn().mockResolvedValue(undefined) };

    await new SlaNotificationOutboxProcessor().dispatchByIds(
      repository,
      transport,
      [first.record.id!],
      asOf,
    );

    expect(transport.send).toHaveBeenCalledTimes(1);
    expect(transport.send).toHaveBeenCalledWith(expect.objectContaining({ ticketId: 99 }));
  });
});
