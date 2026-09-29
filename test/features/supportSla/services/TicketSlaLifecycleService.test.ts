import type {
  IBusinessCalendar,
  ISlaPolicyAdministrationRecord,
  ISlaProjectSlaMapping,
} from "@features/supportSla";
import TicketSlaLifecycleService from "@features/supportSla/services/TicketSlaLifecycleService";
import { createSlaProjectionCalendar } from "@features/supportSla/services/SlaProjectionCalendarFactory";

const policy: ISlaPolicyAdministrationRecord = {
  id: 10,
  code: "SLA-CRIT",
  name: "Critical 24x7",
  calendarType: "AlwaysOn",
  responseMinutes: 30,
  onsiteMinutes: 60,
  workaroundMinutes: 120,
  resolutionMinutes: 480,
  effectiveFrom: "2026-01-01T00:00:00.000Z",
  revisionLabel: "4.0",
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
};
const openedAt = new Date("2026-07-30T00:00:00.000Z");
const businessCalendar: IBusinessCalendar = {
  id: 2,
  code: "CLD-02",
  name: "Vietnam office",
  timeZone: "Asia/Ho_Chi_Minh",
  workingPeriods: [
    { weekday: "Monday", startMinuteOfDay: 480, endMinuteOfDay: 1020 },
    { weekday: "Tuesday", startMinuteOfDay: 480, endMinuteOfDay: 1020 },
    { weekday: "Wednesday", startMinuteOfDay: 480, endMinuteOfDay: 1020 },
    { weekday: "Thursday", startMinuteOfDay: 480, endMinuteOfDay: 1020 },
    { weekday: "Friday", startMinuteOfDay: 480, endMinuteOfDay: 1020 },
  ],
  holidays: [],
  status: "Published",
  isActive: true,
};

const start = () => new TicketSlaLifecycleService().start({
  ticketId: 99,
  ticketCode: "TSS-99",
  projectId: 7,
  severity: "Critical",
  openedAt,
  actor: "System",
  policies: [policy],
  mappings: [mapping],
  warningPercent: 30,
  riskPercent: 50,
});

describe("TicketSlaLifecycleService", () => {
  it("freezes SLA at cancellation and starts a fresh cycle when reopened", () => {
    const service = new TicketSlaLifecycleService();
    const calendar = { kind: "AlwaysOn" } as const;
    const firstResponse = service.recordFirstResponse(start(), new Date("2026-07-30T00:10:00.000Z"), "Agent");
    const cancelledAt = new Date("2026-07-30T01:00:00.000Z");
    const cancelled = service.recordMilestone(firstResponse, "Cancel", cancelledAt, "Agent", calendar);
    expect(cancelled.snapshot.actuals.cancelledAt).toEqual(cancelledAt);
    expect(cancelled.snapshot.actuals.resolutionMinutesActual).toBe(60);
    expect(service.toReadModel(cancelled, new Date("2026-07-31T00:00:00.000Z"), calendar).state).toBe("Met");
    expect(service.evaluate(cancelled, new Date("2026-07-31T00:00:00.000Z"), "Monitor", calendar).snapshot.state).toBe("Met");

    const reopenedAt = new Date("2026-07-31T00:00:00.000Z");
    const reopened = service.restartTerminal(cancelled, reopenedAt, "Agent", calendar);
    expect(reopened.snapshot.projection?.startedAt).toEqual(reopenedAt);
    expect(reopened.snapshot.projection?.clocks.resolution?.dueAt).toEqual(new Date("2026-07-31T08:00:00.000Z"));
    expect(reopened.snapshot.actuals).toEqual({});
    expect(reopened.events.filter((event) => event.type === "TICKET_CANCELLED")).toHaveLength(1);
    expect(reopened.events.filter((event) => event.type === "TICKET_REOPENED")).toHaveLength(1);
    expect(service.restartTerminal(reopened, new Date("2026-07-31T00:01:00.000Z"), "Agent", calendar))
      .toBe(reopened);

    const respondedAgain = service.recordFirstResponse(reopened, new Date("2026-07-31T00:05:00.000Z"), "Agent", calendar);
    expect(respondedAgain.snapshot.actuals.responseMinutesActual).toBe(5);
    expect(respondedAgain.events.filter((event) => event.type === "FIRST_RESPONSE_RECORDED")).toHaveLength(2);
    const cancelledAgain = service.recordMilestone(respondedAgain, "Cancel", new Date("2026-07-31T01:00:00.000Z"), "Agent", calendar);
    expect(cancelledAgain.snapshot.actuals.cancelledAt).toEqual(new Date("2026-07-31T01:00:00.000Z"));
    expect(cancelledAgain.events.filter((event) => event.type === "TICKET_CANCELLED")).toHaveLength(2);

    const legacyCancelled = { ...cancelled, snapshot: {
      ...cancelled.snapshot,
      actuals: { ...cancelled.snapshot.actuals, cancelledAt: undefined },
    } };
    expect(service.restartTerminal(legacyCancelled, reopenedAt, "Agent", calendar).snapshot.projection?.startedAt)
      .toEqual(reopenedAt);
  });

  it("keeps the resolved SLA outcome when closed and restarts it on reopen", () => {
    const service = new TicketSlaLifecycleService();
    const calendar = { kind: "AlwaysOn" } as const;
    const resolved = service.recordResolved(start(), new Date("2026-07-30T07:00:00.000Z"), "Agent", calendar);
    const closed = service.recordMilestone(resolved, "Closed", new Date("2026-07-30T07:30:00.000Z"), "Agent", calendar);
    expect(closed.snapshot.state).toBe("Met");
    expect(closed.snapshot.nextSlaActionAt).toBeUndefined();
    expect(service.toReadModel(closed, new Date("2026-08-01T00:00:00.000Z"), calendar).state).toBe("Met");

    const reopenedAt = new Date("2026-07-31T00:00:00.000Z");
    const reopened = service.restartTerminal(closed, reopenedAt, "Agent", calendar);
    expect(reopened.snapshot.state).toBe("OnTrack");
    expect(reopened.snapshot.actuals).toEqual({});
    expect(reopened.snapshot.projection?.clocks.resolution?.dueAt).toEqual(new Date("2026-07-31T08:00:00.000Z"));
    expect(reopened.events.filter((event) => event.type === "TICKET_CLOSED")).toHaveLength(1);
    expect(service.restartTerminal(reopened, new Date("2026-07-31T00:01:00.000Z"), "Agent", calendar))
      .toBe(reopened);
  });
  it("pins policy/version/calendar and projects every configured target", () => {
    const aggregate = start();

    expect(aggregate.snapshot.projection?.policy).toEqual(expect.objectContaining({
      id: 10,
      code: "SLA-CRIT",
      revisionLabel: "4.0",
      version: 4,
    }));
    expect(aggregate.snapshot.projection?.clocks).toEqual(expect.objectContaining({
      response: expect.objectContaining({ dueAt: new Date("2026-07-30T00:30:00.000Z") }),
      onsite: expect.objectContaining({ dueAt: new Date("2026-07-30T01:00:00.000Z") }),
      workaround: expect.objectContaining({ dueAt: new Date("2026-07-30T02:00:00.000Z") }),
      resolution: expect.objectContaining({ dueAt: new Date("2026-07-30T08:00:00.000Z") }),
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
    )).toThrow("không được trước thời điểm SLA bắt đầu");
    expect(() => service.recordResolved(
      start(),
      new Date("2026-07-29T23:59:00.000Z"),
      "Agent",
    )).toThrow("không được trước thời điểm SLA bắt đầu");
  });

  it("keeps the five-state SLA status model, deduplicates events and never shows negative remaining", () => {
    const service = new TicketSlaLifecycleService();
    const warning = service.evaluate(start(), new Date("2026-07-30T00:05:00.000Z"));
    const risk = service.evaluate(warning, new Date("2026-07-30T00:20:00.000Z"));
    const breached = service.evaluate(risk, new Date("2026-07-30T10:00:00.000Z"));
    const duplicateBreach = service.evaluate(breached, new Date("2026-07-30T11:00:00.000Z"));
    const readModel = service.toReadModel(duplicateBreach, new Date("2026-07-30T11:00:00.000Z"));

    expect(warning.snapshot.state).toBe("OnTrack");
    expect(risk.snapshot.state).toBe("OnTrack");
    expect(breached.snapshot.state).toBe("Breached");
    expect(duplicateBreach.events.filter((event) => event.type === "SLA_BREACHED")).toHaveLength(1);
    expect(readModel.targets.every((target) => target.remainingMinutes >= 0)).toBe(true);
  });

  it("uses the resolution milestone for the ticket-level status", () => {
    const service = new TicketSlaLifecycleService();
    const readModel = service.toReadModel(
      service.evaluate(start(), new Date("2026-07-30T00:40:00.000Z")),
      new Date("2026-07-30T00:40:00.000Z"),
    );

    expect(readModel.targets.find((target) => target.target === "response")?.state).toBe("Breached");
    expect(readModel.targets.find((target) => target.target === "resolution")?.state).toBe("OnTrack");
    expect(readModel.state).toBe("OnTrack");
  });

  it("shows NotConfigured instead of crashing when a persisted business-hours calendar has no periods", () => {
    const service = new TicketSlaLifecycleService();
    const aggregate = start();
    aggregate.snapshot.projection = {
      ...aggregate.snapshot.projection!,
      calendarType: "BusinessHours",
    };

    const readModel = service.toReadModel(aggregate, openedAt);

    expect(readModel.state).toBe("NotConfigured");
    expect(readModel.targets).toEqual(expect.arrayContaining([
      expect.objectContaining({ target: "response", state: "NotConfigured" }),
    ]));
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
    })).toThrow("cần có lịch tính SLA");
  });

  it("calculates BusinessHours resolution and repairs missing SLA events idempotently", () => {
    const service = new TicketSlaLifecycleService();
    const businessPolicy = {
      ...policy,
      calendarType: "BusinessHours" as const,
      businessCalendarId: businessCalendar.id,
    };
    const projectionCalendar = createSlaProjectionCalendar(businessCalendar);
    if (!projectionCalendar) throw new Error("Expected BusinessHours projection calendar.");
    const aggregate = service.start({
      ticketId: 102,
      ticketCode: "TSS-102",
      projectId: 7,
      severity: "Critical",
      openedAt: new Date(2026, 6, 20, 16, 0),
      actor: "System",
      policies: [businessPolicy],
      mappings: [mapping],
      businessCalendar,
      projectionCalendar,
    });
    const partial = {
      ...aggregate,
      snapshot: {
        ...aggregate.snapshot,
        actuals: {
          ...aggregate.snapshot.actuals,
          resolvedAt: new Date(2026, 6, 21, 10, 0),
        },
      },
    };
    const resolved = service.recordResolved(
      partial,
      new Date(2026, 6, 21, 10, 30),
      "Recovery",
      projectionCalendar,
    );
    expect(resolved.snapshot.actuals.resolutionMinutesActual).toBe(180);
    expect(resolved.events.filter((event) => event.type === "TICKET_RESOLVED")).toHaveLength(1);
    expect(resolved.events.filter((event) => event.type === "SLA_MET")).toHaveLength(1);

    const closed = service.recordMilestone(
      resolved,
      "Closed",
      new Date(2026, 6, 21, 10, 30),
      "Recovery",
      projectionCalendar,
    );
    const retried = service.recordMilestone(
      closed,
      "Closed",
      new Date(2026, 6, 21, 11, 0),
      "Recovery",
      projectionCalendar,
    );
    expect(retried.snapshot.actuals.closedAt).toEqual(new Date(2026, 6, 21, 10, 30));
    expect(retried.events.filter((event) => event.type === "TICKET_CLOSED")).toHaveLength(1);
  });
});
