import {
  SlaNotificationAutomationService,
  type ISlaNotificationOutboxRecord,
  type ISlaPolicyAdministrationRecord,
} from "@features/supportSla";
import { MockSlaAdministrationDataSource } from "@features/supportMock";

describe("MockSlaAdministrationDataSource contract", () => {
  it("keeps SLA seed and mutations behind the datasource boundary", async () => {
    const source = new MockSlaAdministrationDataSource(
      undefined,
      () => new Date("2026-07-30T00:00:00.000Z"),
    );
    const initial = await source.load();
    const candidate: ISlaPolicyAdministrationRecord = {
      ...initial.policies[0],
      id: 0,
      name: "Critical 24x7 v2",
      version: 2,
      effectiveFrom: "2026-08-01",
    };

    const saved = await source.publishPolicy(candidate);
    const reloaded = await source.load();

    expect(saved.id).toBeGreaterThan(0);
    expect(reloaded.policies).toHaveLength(2);
    expect(reloaded.policies[1]).toEqual(expect.objectContaining({
      name: "Critical 24x7 v2",
      version: 2,
    }));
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
    })).rejects.toThrow("Hãy dùng chức năng Tạo version mới");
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
        effectiveFrom: "2026-08-01",
      },
    };

    const results = await Promise.allSettled([
      source.publishPolicyCommand(command),
      source.publishPolicyCommand(command),
    ]);

    expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((item) => item.status === "rejected")).toHaveLength(1);
    expect((await source.load()).policies).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: "SLA-CRIT", version: 2 }),
    ]));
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
