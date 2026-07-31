import type {
  ISlaPolicyAdministrationRecord,
  ISlaProjectSlaMapping,
} from "@features/supportSla";
import TicketSlaLifecycleService from "@features/supportSla/services/TicketSlaLifecycleService";

const policy: ISlaPolicyAdministrationRecord = {
  id: 10,
  code: "SLA-CRIT",
  name: "Critical 24x7",
  severity: "Critical",
  calendarType: "AlwaysOn",
  responseMinutes: 30,
  onsiteMinutes: 60,
  workaroundMinutes: 120,
  resolutionMinutes: 480,
  updateMinutes: 15,
  effectiveFrom: "2026-01-01",
  priority: 10,
  isDefault: false,
  version: 4,
  status: "Published",
};
const mapping: ISlaProjectSlaMapping = {
  id: 20,
  projectId: 7,
  severity: "Critical",
  slaDefinitionId: 10,
  priority: 10,
  effectiveFrom: "2026-01-01",
  isDefault: false,
};
const openedAt = new Date("2026-07-30T00:00:00.000Z");

const start = () => new TicketSlaLifecycleService().start({
  ticketId: 99,
  ticketCode: "TSS-99",
  projectId: 7,
  severity: "Critical",
  openedAt,
  actor: "System",
  policies: [policy],
  mappings: [mapping],
  warningPercent: 70,
  riskPercent: 90,
});

describe("TicketSlaLifecycleService", () => {
  it("pins policy/version/calendar and projects every configured target", () => {
    const aggregate = start();

    expect(aggregate.snapshot.projection?.policy).toEqual(expect.objectContaining({
      id: 10,
      code: "SLA-CRIT",
      version: 4,
    }));
    expect(aggregate.snapshot.projection?.clocks).toEqual(expect.objectContaining({
      response: expect.objectContaining({ dueAt: new Date("2026-07-30T00:30:00.000Z") }),
      onsite: expect.objectContaining({ dueAt: new Date("2026-07-30T01:00:00.000Z") }),
      workaround: expect.objectContaining({ dueAt: new Date("2026-07-30T02:00:00.000Z") }),
      resolution: expect.objectContaining({ dueAt: new Date("2026-07-30T08:00:00.000Z") }),
      update: expect.objectContaining({ dueAt: new Date("2026-07-30T00:15:00.000Z") }),
    }));
    expect(aggregate.events.map((event) => event.type)).toEqual(["SLA_STARTED"]);
  });

  it("returns NotConfigured and an auditable event when no mapping/default matches", () => {
    const aggregate = new TicketSlaLifecycleService().start({
      ticketId: 100,
      ticketCode: "TSS-100",
      projectId: 8,
      severity: "High",
      openedAt,
      actor: "System",
      policies: [policy],
      mappings: [mapping],
    });

    expect(aggregate.snapshot.state).toBe("NotConfigured");
    expect(aggregate.snapshot.projection).toBeUndefined();
    expect(aggregate.events[0].type).toBe("SLA_NOT_CONFIGURED");
  });

  it("records first response and resolution once without recalculating the policy pin", () => {
    const service = new TicketSlaLifecycleService();
    const original = start();
    const responded = service.recordFirstResponse(original, new Date("2026-07-30T00:10:00.000Z"), "Agent");
    const duplicateResponse = service.recordFirstResponse(responded, new Date("2026-07-30T00:20:00.000Z"), "Agent");
    const resolved = service.recordResolved(duplicateResponse, new Date("2026-07-30T07:00:00.000Z"), "Agent");
    const duplicateResolve = service.recordResolved(resolved, new Date("2026-07-30T09:00:00.000Z"), "Agent");

    expect(duplicateResponse.snapshot.actuals.firstResponseAt).toEqual(new Date("2026-07-30T00:10:00.000Z"));
    expect(duplicateResponse.snapshot.actuals.responseMinutesActual).toBe(10);
    expect(duplicateResolve.snapshot.actuals.resolvedAt).toEqual(new Date("2026-07-30T07:00:00.000Z"));
    expect(duplicateResolve.snapshot.actuals.resolutionMinutesActual).toBe(420);
    expect(duplicateResolve.snapshot.state).toBe("Met");
    expect(duplicateResolve.snapshot.projection?.policy.version).toBe(4);
    expect(duplicateResolve.events.filter((event) => event.type === "FIRST_RESPONSE_RECORDED")).toHaveLength(1);
    expect(duplicateResolve.events.filter((event) => event.type === "TICKET_RESOLVED")).toHaveLength(1);
  });

  it("rejects milestone timestamps before SLA start", () => {
    const service = new TicketSlaLifecycleService();

    expect(() => service.recordFirstResponse(
      start(),
      new Date("2026-07-29T23:59:00.000Z"),
      "Agent",
    )).toThrow("cannot precede SLA start");
    expect(() => service.recordResolved(
      start(),
      new Date("2026-07-29T23:59:00.000Z"),
      "Agent",
    )).toThrow("cannot precede SLA start");
  });

  it("uses exact warning/risk/breach boundaries, deduplicates events and never shows negative remaining", () => {
    const service = new TicketSlaLifecycleService();
    const warning = service.evaluate(start(), new Date("2026-07-30T00:11:00.000Z"));
    const risk = service.evaluate(warning, new Date("2026-07-30T00:14:00.000Z"));
    const breached = service.evaluate(risk, new Date("2026-07-30T10:00:00.000Z"));
    const duplicateBreach = service.evaluate(breached, new Date("2026-07-30T11:00:00.000Z"));
    const readModel = service.toReadModel(duplicateBreach, new Date("2026-07-30T11:00:00.000Z"));

    expect(warning.snapshot.state).toBe("Warning");
    expect(risk.snapshot.state).toBe("AtRisk");
    expect(breached.snapshot.state).toBe("Breached");
    expect(duplicateBreach.events.filter((event) => event.type === "SLA_BREACHED")).toHaveLength(1);
    expect(readModel.targets.every((target) => target.remainingMinutes >= 0)).toBe(true);
  });

  it("fails fast when a business-hours policy has no matching pinned calendar", () => {
    expect(() => new TicketSlaLifecycleService().start({
      ticketId: 101,
      ticketCode: "TSS-101",
      projectId: 7,
      severity: "Critical",
      openedAt,
      actor: "System",
      policies: [{ ...policy, calendarType: "BusinessHours", businessCalendarId: 44 }],
      mappings: [mapping],
    })).toThrow("requires a projection calendar");
  });
});
