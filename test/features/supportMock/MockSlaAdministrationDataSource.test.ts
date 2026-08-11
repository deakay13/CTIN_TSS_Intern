import {
  SlaNotificationAutomationService,
  type ISlaNotificationOutboxRecord,
} from "@features/supportSla";
import { MockSlaAdministrationDataSource } from "@features/supportMock";

describe("MockSlaAdministrationDataSource contract", () => {
  it("updates one stable item and exposes its SharePoint-style history", async () => {
    const source = new MockSlaAdministrationDataSource(
      undefined,
      () => new Date("2026-07-30T00:00:00.000Z"),
    );
    const initial = await source.load();
    const seed = initial.policies[0];
    const saved = await source.publishPolicyCommand({
      intent: "CreateNewVersion",
      sourcePolicyId: seed.id,
      draft: {
        ...seed,
        name: "Critical 24x7 v2",
        responseMinutes: 20,
        effectiveFrom: "2026-08-01T00:00:00.000Z",
      },
    });
    const reloaded = await source.load();
    const history = await source.loadPolicyHistory(seed.id);

    expect(saved.id).toBe(seed.id);
    expect(reloaded.policies).toHaveLength(1);
    expect(reloaded.policies[0]).toEqual(expect.objectContaining({
      responseMinutes: 20,
      revisionLabel: "2.0",
      version: 2,
    }));
    expect(history.map((item) => item.versionLabel)).toEqual(["2.0", "1.0"]);
    expect(reloaded.ticketSla.snapshot.projection?.policy.version).toBe(1);
  });

  it("uses the notification repository contract for idempotent outbox writes", async () => {
    const source = new MockSlaAdministrationDataSource();
    const snapshot = await source.load();
    const projection = snapshot.ticketSla.snapshot.projection!;
    const now = projection.startedAt;
    const record: ISlaNotificationOutboxRecord = {
      idempotencyKey: "1001:1:1:response:Warn:Email",
      ticketSlaId: snapshot.ticketSla.snapshot.id,
      ticketId: snapshot.ticketSla.snapshot.ticketId,
      ticketCode: snapshot.ticketSla.snapshot.ticketCode,
      projectId: snapshot.ticketSla.snapshot.projectId,
      policyId: projection.policy.id,
      policyVersion: projection.policy.version,
      warningRuleId: 1,
      target: "response",
      action: "Warn",
      channel: "Email",
      recipients: ["agent@example.test"],
      status: "Pending",
      retryCount: 0,
      maxRetries: 5,
      nextAttemptAt: now,
      createdAt: now,
      updatedAt: now,
    };

    await source.appendNotificationIfAbsent(record);
    await source.appendNotificationIfAbsent(record);

    expect(await source.getNotificationLogs()).toHaveLength(1);
  });

  it("enforces CreateNewCode and canonical version 1 in the mock adapter", async () => {
    const source = new MockSlaAdministrationDataSource();
    const seed = (await source.load()).policies[0];
    const created = await source.publishPolicyCommand({
      intent: "CreateNewCode",
      draft: {
        ...seed,
        code: "  sla-new ",
        name: "New SLA",
      },
    });

    expect(created).toMatchObject({ code: "SLA-NEW", version: 1 });
    await expect(source.publishPolicyCommand({
      intent: "CreateNewCode",
      draft: {
        ...seed,
        code: " sla-new ",
        name: "Duplicate SLA",
      },
    })).rejects.toThrow("cập nhật item SLA hiện tại");
  });

  it("allows only one concurrent request for the same next version", async () => {
    const source = new MockSlaAdministrationDataSource();
    const seed = (await source.load()).policies[0];
    const command = {
      intent: "CreateNewVersion" as const,
      sourcePolicyId: seed.id,
      draft: {
        ...seed,
        code: "CODE-SENT-BY-CLIENT-IS-IGNORED",
        name: "Critical next",
        effectiveFrom: "2026-08-01T00:00:00.000Z",
      },
    };

    const results = await Promise.allSettled([
      source.publishPolicyCommand(command),
      source.publishPolicyCommand(command),
    ]);

    expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((item) => item.status === "rejected")).toHaveLength(1);
    expect((await source.load()).policies).toEqual([
      expect.objectContaining({
        code: "SLA-CRIT",
        revisionLabel: "2.0",
        version: 2,
      }),
    ]);
  });

  it("keeps transition rules outside the adapter", async () => {
    const source = new MockSlaAdministrationDataSource();
    const snapshot = await source.load();
    const service = new SlaNotificationAutomationService();
    const sent = service.markSent({
      ...(await source.appendNotificationIfAbsent({
        idempotencyKey: "contract-record",
        ticketId: snapshot.ticketSla.snapshot.ticketId,
        ticketCode: snapshot.ticketSla.snapshot.ticketCode,
        projectId: snapshot.ticketSla.snapshot.projectId,
        policyId: snapshot.ticketSla.snapshot.projection!.policy.id,
        policyVersion: 1,
        warningRuleId: 1,
        target: "response",
        action: "Warn",
        channel: "Email",
        recipients: ["agent@example.test"],
        status: "Pending",
        retryCount: 0,
        maxRetries: 5,
        nextAttemptAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      })),
    }, new Date());

    await source.saveNotification(sent);

    expect((await source.getNotificationLogs())[0].status).toBe("Sent");
  });
});
