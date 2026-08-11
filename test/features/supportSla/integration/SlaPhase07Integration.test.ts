import {
  InMemorySlaNotificationRepository,
  SlaControlWorkflowService,
  SlaNotificationAutomationService,
  SlaReportingReadModelService,
  SlaTicketIntegrationService,
  TicketSlaLifecycleService,
  createSlaFeaturePersistence,
  type ISlaPolicyAdministrationRecord,
  type ISlaProjectSlaMapping,
  type ISlaWarningPolicyDefinition,
} from "@features/supportSla";

const policy: ISlaPolicyAdministrationRecord = {
  id: 11,
  code: "SLA-CRIT",
  name: "Critical 24x7",
  severity: "Critical",
  calendarType: "AlwaysOn",
  responseMinutes: 30,
  resolutionMinutes: 120,
  effectiveFrom: "2026-01-01T00:00:00.000Z",
  priority: 10,
  isDefault: false,
  revisionLabel: "1.0",
  version: 1,
  status: "Published",
};

describe("SLA Phase 07 standalone integration", () => {
  it("runs mapping, Ticket snapshot, pause/resume, notification and REP read model", async () => {
    const mapping: ISlaProjectSlaMapping = {
      id: 21,
      projectId: 7,
      severity: "Critical",
      slaDefinitionId: policy.id,
      priority: 10,
      effectiveFrom: "2026-01-01",
      isDefault: false,
    };
    const persistence = createSlaFeaturePersistence({ dataSource: "Standalone" });
    const integration = new SlaTicketIntegrationService(
      persistence.ticketSlas,
      persistence.ticketSlaEvents,
    );
    let aggregate = await integration.start({
      ticketId: 99,
      ticketCode: "TSS-99",
      projectId: 7,
      severity: "Critical",
      openedAt: new Date("2026-07-30T00:00:00.000Z"),
      actor: "Ticket Service",
      policies: [policy],
      mappings: [mapping],
    });
    expect(aggregate.snapshot.id).toBe(1);
    expect(aggregate.events.map((event) => event.type)).toContain("SLA_STARTED");

    const control = new SlaControlWorkflowService();
    aggregate = control.requestPause(aggregate, {
      ticketStatus: "WaitingCustomer",
      reason: "Waiting for customer evidence",
      actor: { id: "engineer", displayName: "Engineer", role: "SupportEngineer" },
      occurredAt: new Date("2026-07-30T00:10:00.000Z"),
    });
    aggregate = control.approvePause(aggregate, {
      actor: { id: "lead", displayName: "Team Lead", role: "TeamLead" },
      occurredAt: new Date("2026-07-30T00:15:00.000Z"),
    });
    aggregate = control.resume(aggregate, {
      ticketStatus: "InProgress",
      actor: { id: "lead", displayName: "Team Lead", role: "TeamLead" },
      occurredAt: new Date("2026-07-30T00:25:00.000Z"),
    });
    aggregate = await integration.persistAggregate(aggregate);
    expect(aggregate.snapshot.pauseHistory).toHaveLength(1);
    expect(aggregate.events.map((event) => event.type)).toContain("SLA_RESUMED");

    const warning: ISlaWarningPolicyDefinition = {
      id: 31,
      slaDefinitionId: policy.id,
      milestone: "Resolution",
      thresholdType: "Percent",
      thresholdPercent: 50,
      action: "EscalateL1",
      recipientPermissionSets: [{ id: 1, code: "TKT_AGENT", title: "Kỹ sư hỗ trợ" }],
      notificationChannels: ["Email"],
      isActive: true,
      warningKey: "31",
    };
    const asOf = new Date("2026-07-30T01:20:00.000Z");
    aggregate = new TicketSlaLifecycleService().evaluate(
      aggregate,
      asOf,
      "SLA Monitor",
    );
    const readModel = new TicketSlaLifecycleService().toReadModel(aggregate, asOf);
    const automation = new SlaNotificationAutomationService();
    const evaluation = automation.evaluate({
      aggregate,
      readModel,
      rules: [warning],
      recipients: { permissionSets: { "1": ["l1@example.test"] } },
      asOf,
    });
    const outbox = new InMemorySlaNotificationRepository();
    await Promise.all(evaluation.candidates.map((candidate) =>
      outbox.appendIfAbsent(candidate)));
    await Promise.all(evaluation.candidates.map((candidate) =>
      outbox.appendIfAbsent(candidate)));
    expect(await outbox.getAll()).toHaveLength(1);

    const report = new SlaReportingReadModelService().build(
      [aggregate.snapshot],
      aggregate.events,
      { permittedProjectIds: [7] },
      asOf,
    );
    expect(report.kpis.total).toBe(1);
    expect(report.riskQueue[0]).toEqual(expect.objectContaining({
      ticketCode: "TSS-99",
      policyCode: "SLA-CRIT",
      policyRevisionLabel: "1.0",
      policyVersion: 1,
    }));

    const stored = await persistence.ticketSlas.getByTicketId(99);
    expect(stored?.projection?.policy.revisionLabel).toBe("1.0");
    expect(stored?.projection?.policy.version).toBe(1);
    expect(stored?.pauseHistory).toHaveLength(1);
  });

  it("requires a WebPartContext before selecting SharePoint adapters", () => {
    expect(() => createSlaFeaturePersistence({
      dataSource: "SharePoint",
    })).toThrow("requires a WebPartContext");
  });
});
