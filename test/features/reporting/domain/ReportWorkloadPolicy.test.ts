import type { IReportWorkloadTicket } from "../../../../src/features/reporting/domain/policies/ReportWorkloadPolicy";
import ReportWorkloadPolicy from "../../../../src/features/reporting/domain/policies/ReportWorkloadPolicy";

const ticket = (overrides: Partial<IReportWorkloadTicket> = {}): IReportWorkloadTicket => ({
  ticketId: 1,
  status: "Assigned",
  statusAtCutoff: "Assigned",
  teamKey: "31",
  teamLabel: "Đội L1",
  assigneeEmail: "engineer@ctin.vn",
  assigneeLabel: "Nguyễn Văn A",
  ...overrides,
});

describe("ReportWorkloadPolicy", () => {
  it("keeps Worklog duration unavailable and reports zero overdue when a group has no SLA", () => {
    const rows = new ReportWorkloadPolicy().calculate({
      tickets: [ticket({ assigneeEmail: undefined, assigneeLabel: undefined })],
      ticketSla: [],
      worklogs: [],
    });

    expect(rows).toEqual([
      expect.objectContaining({
        groupKind: "SupportTeam",
        groupKey: "31",
        overdue: { kind: "count", value: 0 },
        worklogDuration: { kind: "unavailable" },
      }),
    ]);
  });

  it("counts an active Breached ticket once for its team and normalized engineer", () => {
    const rows = new ReportWorkloadPolicy().calculate({
      tickets: [
        ticket({ status: "In Progress", statusAtCutoff: "In Progress", assigneeEmail: " Engineer@ctin.vn " }),
        ticket({ status: "In Progress", statusAtCutoff: "In Progress" }),
      ],
      ticketSla: [{ ticketId: 1, slaStatus: "Breached" }],
      worklogs: [{ ticketId: 1, durationMinutes: undefined }],
    });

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
    const rows = new ReportWorkloadPolicy().calculate({
      tickets: [ticket({ status: "Closed", statusAtCutoff: "Resolved", assigneeEmail: undefined, assigneeLabel: undefined })],
      ticketSla: [{ ticketId: 1, slaStatus: "Breached" }],
      worklogs: [],
    });

    expect(rows[0]).toMatchObject({ overdue: { kind: "count", value: 1 }, closed: 1 });
  });

  it.each(["Closed", "Cancelled", "Soft Deleted"] as const)(
    "does not count a Breached ticket that was %s at the cutoff",
    (statusAtCutoff) => {
      const rows = new ReportWorkloadPolicy().calculate({
        tickets: [ticket({ statusAtCutoff, assigneeEmail: undefined, assigneeLabel: undefined })],
        ticketSla: [{ ticketId: 1, slaStatus: "Breached" }],
        worklogs: [],
      });

      expect(rows[0]).toMatchObject({ overdue: { kind: "count", value: 0 } });
    },
  );

  it.each(["On Track", "At Risk", "Met"] as const)(
    "does not count an active ticket whose SLA was %s at the cutoff",
    (slaStatus) => {
      const rows = new ReportWorkloadPolicy().calculate({
        tickets: [ticket({ statusAtCutoff: "Waiting", assigneeEmail: undefined, assigneeLabel: undefined })],
        ticketSla: [{ ticketId: 1, slaStatus }],
        worklogs: [],
      });

      expect(rows[0]).toMatchObject({ overdue: { kind: "count", value: 0 } });
    },
  );

  it("counts each ticket once per stable team and normalized engineer group", () => {
    const rows = new ReportWorkloadPolicy().calculate({
      tickets: [
        ticket({ ticketId: 1, status: "Waiting", statusAtCutoff: "Waiting", assigneeEmail: " Engineer@ctin.vn " }),
        ticket({ ticketId: 1, status: "Waiting", statusAtCutoff: "Waiting" }),
        ticket({ ticketId: 2, status: "Closed", statusAtCutoff: "Closed" }),
      ],
      ticketSla: [
        { ticketId: 1, slaStatus: "Breached" },
        { ticketId: 2, slaStatus: "Breached" },
      ],
      worklogs: [{ ticketId: 1, durationMinutes: 30 }, { ticketId: 2, durationMinutes: 15 }],
    });

    expect(rows).toEqual(expect.arrayContaining([
      expect.objectContaining({
        groupKind: "SupportTeam", groupKey: "31", assigned: 2, waiting: 1, closed: 1,
        overdue: { kind: "count", value: 1 }, worklogDuration: { kind: "minutes", value: 45 },
      }),
      expect.objectContaining({
        groupKind: "Engineer", groupKey: "engineer@ctin.vn", assigned: 2, waiting: 1, closed: 1,
        overdue: { kind: "count", value: 1 }, worklogDuration: { kind: "minutes", value: 45 },
      }),
    ]));
  });
});
