import {
  InMemorySlaNotificationRepository,
  SlaNotificationAutomationService,
  TicketSlaLifecycleService,
  type ISlaPolicyAdministrationRecord,
  type ISlaProjectSlaMapping,
  type ISlaWarningPolicyDefinition,
} from "@features/supportSla";

const policy: ISlaPolicyAdministrationRecord = {
  id: 1,
  code: "SLA-CRIT",
  name: "Critical",
  calendarType: "AlwaysOn",
  responseMinutes: 100,
  resolutionMinutes: 500,
  effectiveFrom: "2026-01-01T00:00:00.000Z",
  revisionLabel: "2.0",
  version: 2,
  status: "Published",
};
const mapping: ISlaProjectSlaMapping = {
  id: 1,
  projectId: 7,
  severity: "Critical",
  slaDefinitionId: 1,
  priority: 10,
  effectiveFrom: "2026-01-01",
};
const rules: readonly ISlaWarningPolicyDefinition[] = [
  { id: 10, slaDefinitionId: 1, milestone: "Response", thresholdMinutes: 50, action: "Warn", recipientPermissionSets: [{ id: 1, code: "TKT_AGENT", title: "Agent" }], notificationChannels: ["Email"], isActive: true, warningKey: "10" },
  { id: 11, slaDefinitionId: 1, milestone: "Response", thresholdMinutes: 80, action: "L2", recipientPermissionSets: [{ id: 2, code: "TL_L1", title: "Lead" }], notificationChannels: ["Email"], isActive: true, warningKey: "11" },
  { id: 12, slaDefinitionId: 1, milestone: "Resolution", thresholdMinutes: 100, action: "Leadership", recipientPermissionSets: [{ id: 3, code: "ADM_SYS_ADMIN", title: "Admin" }], notificationChannels: ["Email"], isActive: true, warningKey: "12" },
];
const openedAt = new Date("2026-07-30T00:00:00.000Z");
const aggregate = () => new TicketSlaLifecycleService().start({
  ticketId: 99,
  ticketCode: "TSS-99",
  projectId: 7,
  severity: "Critical",
  openedAt,
  actor: "System",
  policies: [policy],
  mappings: [mapping],
});

describe("SlaNotificationAutomationService", () => {
  it("resolves recipients from ADM permission sets", () => {
    const lifecycle = new TicketSlaLifecycleService();
    const current = aggregate();
    const readModel = lifecycle.toReadModel(current, new Date("2026-07-30T01:25:00.000Z"));
    const result = new SlaNotificationAutomationService().evaluate({
      aggregate: current,
      readModel,
      rules: [{
        id: 13,
        slaDefinitionId: 1,
        milestone: "Response",
        thresholdMinutes: 20,
        action: "L2",
        recipientPermissionSets: [{ id: 2, code: "TL_L1", title: "Lead" }],
        notificationChannels: ["Email"],
        isActive: true,
        warningKey: "13",
      }],
      recipients: { permissionSets: { "2": ["l2@example.test"] } },
      asOf: new Date("2026-07-30T01:25:00.000Z"),
    });

    expect(result.candidates[0]).toEqual(expect.objectContaining({
      action: "L2",
      recipients: ["l2@example.test"],
    }));
    expect(result.candidates.map((item) => item.channel)).toEqual(["Email"]);
  });

  it("creates candidates only for reached thresholds and resolves/deduplicates recipients", () => {
    const lifecycle = new TicketSlaLifecycleService();
    const current = aggregate();
    const readModel = lifecycle.toReadModel(current, new Date("2026-07-30T00:50:00.000Z"));

    const result = new SlaNotificationAutomationService().evaluate({
      aggregate: current,
      readModel,
      rules,
      recipients: {
        permissionSets: {
          "1": ["Agent@Example.Test", "LEAD@example.test"],
          "2": ["l2@example.test"],
          "3": ["director@example.test"],
        },
      },
      asOf: new Date("2026-07-30T00:50:00.000Z"),
    });

    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0]).toEqual(expect.objectContaining({
      idempotencyKey: "99:2.0:10:response:Warn:Email",
      policyRevisionLabel: "2.0",
      action: "Warn",
      recipients: ["agent@example.test", "lead@example.test"],
      status: "Pending",
    }));
    expect(result.issues).toEqual([]);
  });

  it("reports missing recipients without blocking other valid rules", () => {
    const lifecycle = new TicketSlaLifecycleService();
    const current = aggregate();
    const readModel = lifecycle.toReadModel(current, new Date("2026-07-30T01:20:00.000Z"));
    const result = new SlaNotificationAutomationService().evaluate({
      aggregate: current,
      readModel,
      rules,
      recipients: { permissionSets: { "1": ["agent@example.test"] } },
      asOf: new Date("2026-07-30T01:20:00.000Z"),
    });

    expect(result.candidates.map((item) => item.warningRuleId)).toEqual([10]);
    expect(result.issues).toContainEqual(expect.objectContaining({ warningRuleId: 11, code: "MISSING_RECIPIENT" }));
  });

  it("does not notify a paused or resolved Ticket SLA", () => {
    const lifecycle = new TicketSlaLifecycleService();
    const current = aggregate();
    const paused = {
      ...current,
      snapshot: {
        ...current.snapshot,
        projection: { ...current.snapshot.projection!, pauseReason: "PendingCustomer" as const },
      },
    };
    const resolved = lifecycle.recordResolved(current, new Date("2026-07-30T02:00:00.000Z"), "Agent");
    const service = new SlaNotificationAutomationService();

    expect(service.evaluate({
      aggregate: paused,
      readModel: lifecycle.toReadModel(paused, new Date("2026-07-30T01:00:00.000Z")),
      rules,
      recipients: { permissionSets: { "1": ["agent@example.test"] } },
      asOf: new Date("2026-07-30T01:00:00.000Z"),
    }).candidates).toEqual([]);
    expect(service.evaluate({
      aggregate: resolved,
      readModel: lifecycle.toReadModel(resolved, new Date("2026-07-30T02:00:00.000Z")),
      rules,
      recipients: { permissionSets: { "1": ["agent@example.test"] } },
      asOf: new Date("2026-07-30T02:00:00.000Z"),
    }).candidates).toEqual([]);
    const cancelled = {
      ...current,
      snapshot: { ...current.snapshot, ticketStatus: "Cancelled" },
    };
    expect(service.evaluate({
      aggregate: cancelled,
      readModel: lifecycle.toReadModel(cancelled, new Date("2026-07-30T02:00:00.000Z")),
      rules,
      recipients: { permissionSets: { "1": ["agent@example.test"] } },
      asOf: new Date("2026-07-30T02:00:00.000Z"),
    }).candidates).toEqual([]);
  });

  it("enqueues concurrently by stable idempotency key without duplicates", async () => {
    const lifecycle = new TicketSlaLifecycleService();
    const current = aggregate();
    const asOf = new Date("2026-07-30T00:50:00.000Z");
    const service = new SlaNotificationAutomationService();
    const candidate = service.evaluate({
      aggregate: current,
      readModel: lifecycle.toReadModel(current, asOf),
      rules,
      recipients: { permissionSets: { "1": ["agent@example.test"] } },
      asOf,
    }).candidates;
    const repository = new InMemorySlaNotificationRepository();

    const results = await Promise.all([
      service.enqueue(repository, candidate),
      service.enqueue(repository, candidate),
    ]);

    expect(results.reduce((sum, result) => sum + result.created, 0)).toBe(1);
    expect(await repository.getAll()).toHaveLength(1);
  });

  it("uses exponential retry, dead-letter ceiling and controlled replay", () => {
    const service = new SlaNotificationAutomationService();
    const current = aggregate();
    const readModel = new TicketSlaLifecycleService().toReadModel(current, new Date("2026-07-30T00:50:00.000Z"));
    const pending = service.evaluate({
      aggregate: current,
      readModel,
      rules,
      recipients: { permissionSets: { "1": ["agent@example.test"] } },
      asOf: new Date("2026-07-30T00:50:00.000Z"),
      maxRetries: 2,
    }).candidates[0];
    const failed = service.markFailed(pending, "Flow timeout", new Date("2026-07-30T01:00:00.000Z"));
    const deadLetter = service.markFailed(failed, "Flow timeout again", new Date("2026-07-30T01:05:00.000Z"));
    const replayed = service.replay(deadLetter, "Operator verified connector", new Date("2026-07-30T02:00:00.000Z"));

    expect(failed).toEqual(expect.objectContaining({
      status: "Failed",
      retryCount: 1,
      nextAttemptAt: new Date("2026-07-30T01:05:00.000Z"),
    }));
    expect(deadLetter).toEqual(expect.objectContaining({ status: "DeadLetter", retryCount: 2, nextAttemptAt: undefined }));
    expect(replayed).toEqual(expect.objectContaining({ status: "Pending", retryCount: 0, nextAttemptAt: new Date("2026-07-30T02:00:00.000Z") }));
    expect(replayed.idempotencyKey).toBe(pending.idempotencyKey);
  });

  it("calculates the next indexed scheduler action and skips an unconfigured business calendar", () => {
    const service = new SlaNotificationAutomationService();
    const current = aggregate();
    expect(service.getNextActionAt({
      aggregate: current,
      rules,
      asOf: openedAt,
    })).toEqual(new Date("2026-07-30T00:50:00.000Z"));
    expect(service.getNextActionAt({
      aggregate: current,
      rules,
      asOf: new Date("2026-07-30T01:00:00.000Z"),
    })).toEqual(new Date("2026-07-30T01:00:00.000Z"));

    const business = {
      ...current,
      snapshot: {
        ...current.snapshot,
        projection: { ...current.snapshot.projection!, calendarType: "BusinessHours" as const },
      },
    };
    expect(service.getNextActionAt({
      aggregate: business,
      rules,
      asOf: openedAt,
    })).toBeUndefined();
  });
});
