import {
  InMemorySlaNotificationRepository,
  type ISlaNotificationOutboxRecord,
} from "@features/supportSla";

const record = (key: string, nextAttemptAt: Date): ISlaNotificationOutboxRecord => ({
  idempotencyKey: key,
  ticketId: 1,
  ticketCode: "TSS-1",
  projectId: 1,
  policyId: 1,
  policyVersion: 1,
  warningRuleId: 1,
  target: "response",
  action: "Warn",
  channel: "Email",
  recipients: ["agent@example.test"],
  status: "Pending",
  retryCount: 0,
  maxRetries: 5,
  nextAttemptAt,
  createdAt: nextAttemptAt,
  updatedAt: nextAttemptAt,
});

describe("InMemorySlaNotificationRepository", () => {
  it("returns due records in bounded chronological batches", async () => {
    const repository = new InMemorySlaNotificationRepository();
    await repository.appendIfAbsent(record("second", new Date("2026-07-30T00:02:00.000Z")));
    await repository.appendIfAbsent(record("first", new Date("2026-07-30T00:01:00.000Z")));

    const due = await repository.getDue(new Date("2026-07-30T01:00:00.000Z"), 1);

    expect(due.map((item) => item.idempotencyKey)).toEqual(["first"]);
    await expect(repository.getDue(new Date(), 5000)).rejects.toThrow("[1, 4999]");
  });
});
