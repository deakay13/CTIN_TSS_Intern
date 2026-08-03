import ReportWorkloadPolicy from "../../../../src/features/reporting/domain/policies/ReportWorkloadPolicy";

describe("ReportWorkloadPolicy", () => {
  it("keeps Worklog duration unavailable when a group has no stored Worklog rows", () => {
    const rows = new ReportWorkloadPolicy().calculate({
      tickets: [{
        ticketId: 1,
        status: "Assigned",
        teamKey: "31",
        teamLabel: "Đội L1",
      }],
      ticketSla: [],
      worklogs: [],
    });

    expect(rows).toEqual([
      expect.objectContaining({
        groupKind: "SupportTeam",
        groupKey: "31",
        worklogDuration: { kind: "unavailable" },
      }),
    ]);
  });

  it("keeps unresolved overdue and incomplete Worklog unavailable", () => {
    const rows = new ReportWorkloadPolicy().calculate({
      tickets: [{
        ticketId: 1, status: "In Progress", teamKey: "31", teamLabel: "Đội L1",
        assigneeEmail: "engineer@ctin.vn", assigneeLabel: "Nguyễn Văn A",
      }],
      ticketSla: [{ ticketId: 1, slaStatus: "Breached" }],
      worklogs: [{ ticketId: 1, durationMinutes: undefined }],
    });

    expect(rows).toEqual(expect.arrayContaining([
      expect.objectContaining({
        groupKind: "SupportTeam", groupKey: "31", assigned: 1, inProgress: 1,
        overdue: { kind: "unavailable" }, worklogDuration: { kind: "unavailable" },
      }),
      expect.objectContaining({
        groupKind: "Engineer", groupKey: "engineer@ctin.vn", assigned: 1, inProgress: 1,
        overdue: { kind: "unavailable" }, worklogDuration: { kind: "unavailable" },
      }),
    ]));
  });

  it("counts each ticket once per stable team and normalized engineer group", () => {
    const rows = new ReportWorkloadPolicy().calculate({
      tickets: [
        { ticketId: 1, status: "Waiting", teamKey: "31", teamLabel: "Đội L1", assigneeEmail: " Engineer@ctin.vn " },
        { ticketId: 1, status: "Waiting", teamKey: "31", teamLabel: "Đội L1", assigneeEmail: "engineer@ctin.vn" },
        { ticketId: 2, status: "Closed", teamKey: "31", teamLabel: "Đội L1", assigneeEmail: "engineer@ctin.vn" },
      ],
      ticketSla: [],
      worklogs: [{ ticketId: 1, durationMinutes: 30 }, { ticketId: 2, durationMinutes: 15 }],
    });

    expect(rows).toEqual(expect.arrayContaining([
      expect.objectContaining({
        groupKind: "SupportTeam", groupKey: "31", assigned: 2, waiting: 1, closed: 1,
        worklogDuration: { kind: "minutes", value: 45 },
      }),
      expect.objectContaining({
        groupKind: "Engineer", groupKey: "engineer@ctin.vn", assigned: 2, waiting: 1, closed: 1,
        worklogDuration: { kind: "minutes", value: 45 },
      }),
    ]));
  });
});
