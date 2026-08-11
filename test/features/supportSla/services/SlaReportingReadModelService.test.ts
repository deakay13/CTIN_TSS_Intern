import {
  SlaReportingReadModelService,
  TicketSlaLifecycleService,
  type ISlaPolicyAdministrationRecord,
  type ISlaProjectSlaMapping,
  type ITicketSlaAggregate,
} from "@features/supportSla";

const policy = (
  id: number,
  projectId: number,
): ISlaPolicyAdministrationRecord => ({
  id,
  code: `SLA-${projectId}`,
  name: `Project ${projectId}`,
  severity: "Critical",
  calendarType: "AlwaysOn",
  responseMinutes: 30,
  resolutionMinutes: 60,
  effectiveFrom: "2026-01-01T00:00:00.000Z",
  priority: 10,
  isDefault: false,
  revisionLabel: "1.0",
  version: 1,
  status: "Published",
});

const aggregate = (
  ticketId: number,
  projectId: number,
  state: ITicketSlaAggregate["snapshot"]["state"],
): ITicketSlaAggregate => {
  const definition = policy(projectId, projectId);
  const mapping: ISlaProjectSlaMapping = {
    id: projectId,
    projectId,
    severity: "Critical",
    slaDefinitionId: definition.id,
    priority: 10,
    effectiveFrom: "2026-01-01",
    isDefault: false,
  };
  const started = new TicketSlaLifecycleService().start({
    ticketId,
    ticketCode: `TSS-${ticketId}`,
    projectId,
    severity: "Critical",
    openedAt: new Date("2026-07-30T00:00:00.000Z"),
    actor: "System",
    policies: [definition],
    mappings: [mapping],
  });
  return {
    snapshot: { ...started.snapshot, state },
    events: started.events,
  };
};

describe("SlaReportingReadModelService Phase 07 REP boundary", () => {
  it("enforces project data scope and reads only immutable snapshots/events", () => {
    const projectOne = aggregate(101, 1, "AtRisk");
    const projectTwo = aggregate(202, 2, "Breached");
    const service = new SlaReportingReadModelService();

    const result = service.build(
      [projectOne.snapshot, projectTwo.snapshot],
      [...projectOne.events, ...projectTwo.events],
      { permittedProjectIds: [1] },
      new Date("2026-07-30T00:50:00.000Z"),
    );

    expect(result.kpis).toEqual(expect.objectContaining({
      total: 1,
      atRisk: 1,
      breached: 0,
    }));
    expect(result.riskQueue).toHaveLength(1);
    expect(result.riskQueue[0]).toEqual(expect.objectContaining({
      ticketId: 101,
      projectId: 1,
      policyCode: "SLA-1",
      policyRevisionLabel: "1.0",
      policyVersion: 1,
    }));
    expect(result.recentEvents.every((event) => event.projectId === 1)).toBe(true);
  });

  it("treats an empty project scope as no access", () => {
    const current = aggregate(101, 1, "OnTrack");
    const result = new SlaReportingReadModelService().build(
      [current.snapshot],
      current.events,
      { permittedProjectIds: [] },
      new Date("2026-07-30T00:10:00.000Z"),
    );

    expect(result.kpis.total).toBe(0);
    expect(result.riskQueue).toEqual([]);
    expect(result.recentEvents).toEqual([]);
  });

  it("sorts the SLA risk queue by remaining time then severity", () => {
    const first = aggregate(101, 1, "AtRisk");
    const second = aggregate(102, 1, "Breached");
    second.snapshot.projection!.clocks.response!.dueAt =
      new Date("2026-07-29T23:30:00.000Z");

    const result = new SlaReportingReadModelService().build(
      [first.snapshot, second.snapshot],
      [],
      {},
      new Date("2026-07-30T00:00:00.000Z"),
    );

    expect(result.riskQueue.map((item) => item.ticketId)).toEqual([102, 101]);
  });

  it("requires confirmation and routes large exports to a background job", () => {
    const service = new SlaReportingReadModelService();

    expect(service.planExport(100, 1000)).toEqual({
      rowCount: 100,
      requiresConfirmation: true,
      executionMode: "Inline",
    });
    expect(service.planExport(1001, 1000).executionMode).toBe("Background");
    expect(() => service.planExport(1, 5000)).toThrow("[1, 4999]");
  });
});
