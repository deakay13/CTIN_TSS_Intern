import SlaTicketGatewayAdapter from "@features/supportSla/services/SlaTicketGatewayAdapter";
import type { ITicketSlaAggregate } from "@features/supportSla/models/ITicketSlaLifecycle";
import { SLA_PERMISSION_ACTION_CODES } from "@features/supportSla/constants";

const aggregate = (): ITicketSlaAggregate => ({
  snapshot: {
    id: 769,
    ticketId: 839,
    ticketCode: "TSS-202608-0013",
    projectId: 7,
    severity: "Critical",
    state: "OnTrack",
    projection: {
      policy: {
        id: 1,
        code: "SLA-01",
        version: 1,
        warningPercent: 30,
        riskPercent: 50,
      },
      calendarType: "BusinessHours",
      startedAt: new Date("2026-08-12T08:00:00.000Z"),
      clocks: {},
    },
    calendarSnapshot: {
      id: 2,
      code: "CLD-02",
      name: "Vietnam office",
      timeZone: "Asia/Ho_Chi_Minh",
      workingPeriods: [{ weekday: "Wednesday", startMinuteOfDay: 480, endMinuteOfDay: 1020 }],
      holidays: [],
    },
    actuals: {},
    pauseHistory: [],
    createdAt: new Date("2026-08-12T08:00:00.000Z"),
    updatedAt: new Date("2026-08-12T08:00:00.000Z"),
  },
  events: [],
});

describe("SlaTicketGatewayAdapter", () => {
  it("exposes the Project SLA mapping priority for severity auto-selection", async () => {
    const openedAt = new Date("2026-08-22T00:00:00.000Z");
    const prepared = {
      ticketId: 0,
      ticketCode: "VALIDATE",
      projectId: 126,
      severity: "Medium",
      openedAt,
      actor: "TKT",
      policies: [{
        id: 7,
        code: "SLA-07",
        name: "SLA-07",
        calendarType: "AlwaysOn",
        responseMinutes: 30,
        effectiveFrom: "2026-01-01T00:00:00.000Z",
        revisionLabel: "1.0",
        version: 1,
        status: "Published",
      }],
      mappings: [
        {
          id: 5,
          projectId: 126,
          severityId: 3,
          severity: "Medium",
          slaDefinitionId: 7,
          priority: 20,
          effectiveFrom: "2026-01-01",
        },
        {
          id: 6,
          projectId: 126,
          severityId: 3,
          severity: "Medium",
          slaDefinitionId: 7,
          priority: 10,
          effectiveFrom: "2026-01-01",
        },
      ],
    };
    const gateway = new SlaTicketGatewayAdapter(
      { validateConfiguration: jest.fn(async () => prepared) } as any,
      {} as any,
      { loadByTicketId: async () => undefined },
    );

    await expect(gateway.validateConfiguration({
      id: 0,
      ticketCode: "VALIDATE",
      projectId: 126,
      severityId: 3,
      createdAt: openedAt,
    })).resolves.toEqual(expect.objectContaining({
      state: "OnTrack",
      projectSlaMappingPriority: 10,
    }));
  });

  it("returns NotConfigured when Project and Severity have no Published SLA mapping", async () => {
    const gateway = new SlaTicketGatewayAdapter(
      {
        validateConfiguration: jest.fn(async () => {
          throw new Error("No Published SLA Definition maps Project #126 and Severity #3.");
        }),
      } as any,
      {} as any,
      { loadByTicketId: async () => undefined },
    );

    await expect(gateway.validateConfiguration({
      id: 0,
      ticketCode: "PREVIEW",
      projectId: 126,
      severityId: 3,
      createdAt: new Date("2026-08-22T00:00:00.000Z"),
    })).resolves.toEqual({ state: "NotConfigured" });
  });

  it.each([
    "No effective SLA mapping exists for Project #126 and Severity #3 at 2026-08-22T00:00:00.000Z.",
    "Effective SLA mapping for Project #126 and Severity #3 does not reference a Published SLA Definition.",
    "No valid SLA mapping is configured for Project #126 and Severity #3.",
  ])("returns NotConfigured for an absent or unusable configuration: %s", async (message) => {
    const gateway = new SlaTicketGatewayAdapter(
      { validateConfiguration: jest.fn(async () => { throw new Error(message); }) } as any,
      {} as any,
      { loadByTicketId: async () => undefined },
    );

    await expect(gateway.validateConfiguration({
      id: 0,
      ticketCode: "PREVIEW",
      projectId: 126,
      severityId: 3,
      createdAt: new Date("2026-08-22T00:00:00.000Z"),
    })).resolves.toEqual({ state: "NotConfigured" });
  });

  it("passes the persisted BusinessHours calendar to Resolve and Close", async () => {
    const integration = {
      recordResolved: jest.fn(async (...args: unknown[]) => args[0] as ITicketSlaAggregate),
      recordMilestone: jest.fn(async (...args: unknown[]) => args[0] as ITicketSlaAggregate),
    };
    const gateway = new SlaTicketGatewayAdapter(
      {} as any,
      integration as any,
      { loadByTicketId: async () => aggregate() },
    );

    await gateway.signalMilestone(839, "Resolved", new Date("2026-08-12T14:00:00.000Z"));
    await gateway.signalMilestone(839, "Closed", new Date("2026-08-12T14:45:03.000Z"));

    const resolvedCalendar = integration.recordResolved.mock.calls[0][3];
    const closedCalendar = integration.recordMilestone.mock.calls[0][4];
    expect(resolvedCalendar).toEqual(expect.objectContaining({ kind: "BusinessHours" }));
    expect(closedCalendar).toEqual(expect.objectContaining({ kind: "BusinessHours" }));
    expect((resolvedCalendar as { getWorkingMinutesBetween(startAt: Date, endAt: Date): number }).getWorkingMinutesBetween(
      new Date(2026, 7, 12, 8, 0),
      new Date(2026, 7, 12, 10, 0),
    )).toBe(120);
  });

  it.each(["Closed", "Cancelled"] as const)("restarts SLA when reopening a %s Ticket", async (ticketStatus) => {
    const previous = aggregate();
    previous.snapshot = { ...previous.snapshot, ticketStatus };
    const integration = {
      restartTerminal: jest.fn(async () => previous),
      recordMilestone: jest.fn(async () => previous),
    };
    const gateway = new SlaTicketGatewayAdapter(
      {} as any,
      integration as any,
      { loadByTicketId: async () => previous },
    );

    await gateway.signalMilestone(839, "Reopen", new Date("2026-08-13T08:00:00.000Z"));

    expect(integration.restartTerminal).toHaveBeenCalledWith(
      previous, expect.any(Date), "TKT", expect.objectContaining({ kind: "BusinessHours" }),
    );
    expect(integration.recordMilestone).not.toHaveBeenCalled();
  });

  it("records a FirstResponse for an OutOfScope aggregate without a Project", async () => {
    const integration = {
      recordFirstResponse: jest.fn(async (...args: unknown[]) => args[0] as ITicketSlaAggregate),
    };
    const outOfScope = aggregate();
    outOfScope.snapshot = { ...outOfScope.snapshot, projectId: 0 };
    const gateway = new SlaTicketGatewayAdapter(
      {} as any,
      integration as any,
      { loadByTicketId: async () => outOfScope },
    );

    await expect(gateway.signalMilestone(839, "FirstResponse", new Date("2026-08-12T14:00:00.000Z")))
      .resolves.toBeUndefined();
    expect(integration.recordFirstResponse).toHaveBeenCalledWith(
      outOfScope,
      expect.any(Date),
      "TKT",
      expect.anything(),
    );
  });

  it("validates the persisted SLA event before the Ticket-owned actual is written", async () => {
    const before = aggregate();
    const occurredAt = new Date("2026-08-12T14:00:00.081Z");
    const persisted: ITicketSlaAggregate = {
      ...before,
      snapshot: {
        ...before.snapshot,
        actuals: { responseMinutesActual: 1 },
      },
      events: [{
        id: 1,
        eventKey: "839:FIRST_RESPONSE_RECORDED:response:1.0",
        ticketSlaId: 769,
        ticketId: 839,
        ticketCode: "TSS-202608-0013",
        projectId: 7,
        type: "FIRST_RESPONSE_RECORDED",
        occurredAt: new Date("2026-08-12T14:00:00.000Z"),
        actor: "TKT",
        state: "OnTrack",
      }],
    };
    const integration = {
      recordFirstResponse: jest.fn(async () => ({ ...before })),
    };
    const loadByTicketId = jest.fn()
      .mockResolvedValueOnce(before)
      .mockResolvedValueOnce(persisted);
    const gateway = new SlaTicketGatewayAdapter(
      {} as any,
      integration as any,
      { loadByTicketId },
    );

    await expect(gateway.signalMilestone(839, "FirstResponse", occurredAt, "assignment:839:1", "corr-1"))
      .resolves.toBeUndefined();
    expect(loadByTicketId).toHaveBeenCalledTimes(2);
  });

  it("rechecks the SharePoint action and project scope before pausing", async () => {
    const persisted: ITicketSlaAggregate[] = [];
    const isResourceAllowed = jest.fn(() => false);
    const gateway = new SlaTicketGatewayAdapter(
      {} as any,
      { persistAggregate: jest.fn(async (value: ITicketSlaAggregate) => {
        persisted.push(value);
        return value;
      }) } as any,
      { loadByTicketId: async () => aggregate() },
      async () => ({
        actor: { id: "engineer@example.test", displayName: "Engineer", role: "SupportEngineer" },
        isResourceAllowed,
      }),
    );

    await expect(gateway.pause(839, "Waiting for customer", new Date("2026-08-12T09:00:00.000Z")))
      .rejects.toThrow("SLA_PERMISSION_DENIED");
    expect(isResourceAllowed).toHaveBeenCalledWith(
      SLA_PERMISSION_ACTION_CODES.ticketOperate,
      expect.objectContaining({ projectKey: "7" }),
    );
    expect(persisted).toHaveLength(0);
  });

  it("does not resume when TKT leaves Waiting without an approved SLA pause", async () => {
    const persistAggregate = jest.fn();
    const gateway = new SlaTicketGatewayAdapter(
      {} as any,
      { persistAggregate } as any,
      { loadByTicketId: async () => aggregate() },
    );

    await gateway.resume(839, new Date("2026-08-12T10:00:00.000Z"));

    expect(persistAggregate).not.toHaveBeenCalled();
  });

  it("treats a repeated identical pending pause request as idempotent", async () => {
    const persisted = aggregate();
    persisted.snapshot = {
      ...persisted.snapshot,
      activePause: {
        requestKey: "839:pause:original",
        status: "PendingApproval",
        ticketStatus: "WaitingCustomer",
        reason: "Customer",
        requestedBy: { id: "engineer@example.test", displayName: "Engineer", role: "SupportEngineer" },
        requestedAt: new Date("2026-08-12T09:00:00.000Z"),
      },
    };
    const persistAggregate = jest.fn();
    const gateway = new SlaTicketGatewayAdapter(
      {} as any,
      { persistAggregate } as any,
      { loadByTicketId: async () => persisted },
    );

    await gateway.pause(839, "Customer", new Date("2026-08-12T09:05:00.000Z"));

    expect(persistAggregate).not.toHaveBeenCalled();
  });
});
