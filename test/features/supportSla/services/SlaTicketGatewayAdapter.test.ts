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
});
