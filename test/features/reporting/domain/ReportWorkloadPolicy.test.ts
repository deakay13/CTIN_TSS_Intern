import type { IReportWorkloadInput, IReportWorkloadTicket } from "../../../../src/features/reporting/domain/policies/ReportWorkloadPolicy";
import ReportWorkloadPolicy from "../../../../src/features/reporting/domain/policies/ReportWorkloadPolicy";

const fromInclusiveUtc = "2026-07-01T00:00:00.000Z";
const toExclusiveUtc = "2026-08-01T00:00:00.000Z";

const ticket = (overrides: Partial<IReportWorkloadTicket> = {}): IReportWorkloadTicket => ({
  ticketId: 1,
  statusAtCutoff: "Assigned",
  teamKey: "31",
  teamLabel: "Đội L1",
  assigneeEmail: "engineer@ctin.vn",
  assigneeLabel: "Nguyễn Văn A",
  ...overrides,
});

const input = (overrides: Partial<IReportWorkloadInput> = {}): IReportWorkloadInput => ({
  fromInclusiveUtc,
  toExclusiveUtc,
  tickets: [],
  ticketSla: [],
  worklogs: [],
  ...overrides,
});

describe("ReportWorkloadPolicy", () => {
  it("reports zero minutes and zero overdue when a group has no Worklog or SLA", () => {
    const rows = new ReportWorkloadPolicy().calculate(input({
      tickets: [ticket({ assigneeEmail: undefined, assigneeLabel: undefined })],
    }));

    expect(rows).toEqual([
      expect.objectContaining({
        groupKind: "SupportTeam",
        groupKey: "31",
        overdue: { kind: "count", value: 0 },
        worklogDuration: { kind: "minutes", value: 0 },
      }),
    ]);
  });

  it("uses cutoff status for In Progress and Waiting instead of the current status", () => {
    const rows = new ReportWorkloadPolicy().calculate(input({
      tickets: [
        ticket({ ticketId: 1, statusAtCutoff: "In Progress" }),
        ticket({ ticketId: 2, statusAtCutoff: "Waiting" }),
      ],
    }));

    expect(rows[0]).toMatchObject({ assigned: 2, inProgress: 1, waiting: 1 });
  });

  it("counts an active Breached ticket once for its team and normalized engineer", () => {
    const rows = new ReportWorkloadPolicy().calculate(input({
      tickets: [
        ticket({ statusAtCutoff: "In Progress", assigneeEmail: " Engineer@ctin.vn " }),
        ticket({ statusAtCutoff: "In Progress" }),
      ],
      ticketSla: [{ ticketId: 1, slaStatus: "Breached" }],
      worklogs: [{ ticketId: 1, durationMinutes: undefined }],
    }));

    expect(rows).toEqual(expect.arrayContaining([
      expect.objectContaining({
        groupKind: "SupportTeam", groupKey: "31", assigned: 1, inProgress: 1,
        overdue: { kind: "count", value: 1 }, worklogDuration: { kind: "unavailable" },
      }),
      expect.objectContaining({
        groupKind: "Engineer", groupKey: "engineer@ctin.vn", assigned: 1, inProgress: 1,
        overdue: { kind: "count", value: 1 }, worklogDuration: { kind: "unavailable" },
      }),
    ]));
  });

  it("counts a Breached Resolved ticket as overdue at the cutoff", () => {
    const rows = new ReportWorkloadPolicy().calculate(input({
      tickets: [ticket({ statusAtCutoff: "Resolved", closedAt: "2026-07-15T00:00:00.000Z", assigneeEmail: undefined, assigneeLabel: undefined })],
      ticketSla: [{ ticketId: 1, slaStatus: "Breached" }],
    }));

    expect(rows[0]).toMatchObject({ overdue: { kind: "count", value: 1 }, closed: 1 });
  });

  it.each(["Closed", "Cancelled", "Soft Deleted"] as const)(
    "does not count a Breached ticket that was %s at the cutoff",
    (statusAtCutoff) => {
      const rows = new ReportWorkloadPolicy().calculate(input({
        tickets: [ticket({ statusAtCutoff, assigneeEmail: undefined, assigneeLabel: undefined })],
        ticketSla: [{ ticketId: 1, slaStatus: "Breached" }],
      }));

      expect(rows[0]).toMatchObject({ overdue: { kind: "count", value: 0 } });
    },
  );

  it.each(["On Track", "At Risk", "Met"] as const)(
    "does not count an active ticket whose SLA was %s at the cutoff",
    (slaStatus) => {
      const rows = new ReportWorkloadPolicy().calculate(input({
        tickets: [ticket({ statusAtCutoff: "Waiting", assigneeEmail: undefined, assigneeLabel: undefined })],
        ticketSla: [{ ticketId: 1, slaStatus }],
      }));

      expect(rows[0]).toMatchObject({ overdue: { kind: "count", value: 0 } });
    },
  );

  it("counts ClosedAt at the inclusive boundary but excludes the exclusive boundary", () => {
    const rows = new ReportWorkloadPolicy().calculate(input({
      tickets: [
        ticket({ ticketId: 1, closedAt: fromInclusiveUtc }),
        ticket({ ticketId: 2, closedAt: "2026-07-31T23:59:59.999Z" }),
        ticket({ ticketId: 3, closedAt: toExclusiveUtc }),
      ],
    }));

    expect(rows[0]).toMatchObject({ assigned: 3, closed: 2 });
  });

  it("sums valid duration and makes the whole group unavailable for missing or negative duration", () => {
    const policy = new ReportWorkloadPolicy();
    const valid = policy.calculate(input({
      tickets: [ticket({ ticketId: 1 }), ticket({ ticketId: 2 })],
      worklogs: [{ ticketId: 1, durationMinutes: 30 }, { ticketId: 2, durationMinutes: 15 }],
    }));
    const missing = policy.calculate(input({
      tickets: [ticket()],
      worklogs: [{ ticketId: 1, durationMinutes: undefined }],
    }));
    const negative = policy.calculate(input({
      tickets: [ticket()],
      worklogs: [{ ticketId: 1, durationMinutes: -1 }],
    }));

    expect(valid[0]).toMatchObject({ worklogDuration: { kind: "minutes", value: 45 } });
    expect(missing[0]).toMatchObject({ worklogDuration: { kind: "unavailable" } });
    expect(negative[0]).toMatchObject({ worklogDuration: { kind: "unavailable" } });
  });

  it("counts only the newest duration in an immutable Worklog correction chain", () => {
    const rows = new ReportWorkloadPolicy().calculate(input({
      tickets: [ticket()],
      worklogs: [
        { ticketId: 1, id: 10, activityType: "Worklog", occurredAt: "2026-07-10T10:00:00.000Z", durationMinutes: 60 },
        { ticketId: 1, id: 11, activityType: "WorklogCorrection", correctionOfActivityId: 10, occurredAt: "2026-07-11T10:00:00.000Z", durationMinutes: 40 },
        { ticketId: 1, id: 12, activityType: "WorklogCorrection", correctionOfActivityId: 11, occurredAt: "2026-07-12T10:00:00.000Z", durationMinutes: 30 },
      ],
    }));

    expect(rows[0]).toMatchObject({ worklogDuration: { kind: "minutes", value: 30 } });
  });

  it("counts each Ticket once per stable team and normalized engineer group", () => {
    const rows = new ReportWorkloadPolicy().calculate(input({
      tickets: [
        ticket({ ticketId: 1, statusAtCutoff: "Waiting", assigneeEmail: " Engineer@ctin.vn " }),
        ticket({ ticketId: 1, statusAtCutoff: "Waiting" }),
        ticket({ ticketId: 2, statusAtCutoff: "Closed", closedAt: "2026-07-20T00:00:00.000Z" }),
      ],
      ticketSla: [
        { ticketId: 1, slaStatus: "Breached" },
        { ticketId: 2, slaStatus: "Breached" },
      ],
      worklogs: [{ ticketId: 1, durationMinutes: 30 }, { ticketId: 2, durationMinutes: 15 }],
    }));

    expect(rows).toEqual(expect.arrayContaining([
      expect.objectContaining({
        groupKind: "SupportTeam", groupKey: "31", assigned: 1, waiting: 1, closed: 1,
        overdue: { kind: "count", value: 1 }, worklogDuration: { kind: "minutes", value: 45 },
      }),
      expect.objectContaining({
        groupKind: "Engineer", groupKey: "engineer@ctin.vn", assigned: 1, waiting: 1, closed: 1,
        overdue: { kind: "count", value: 1 }, worklogDuration: { kind: "minutes", value: 45 },
      }),
    ]));
  });
});
