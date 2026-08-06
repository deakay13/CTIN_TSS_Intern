import ReportSlaRiskPriorityPolicy from "../../../../src/features/reporting/domain/policies/ReportSlaRiskPriorityPolicy";

describe("ReportSlaRiskPriorityPolicy", () => {
  const policy = new ReportSlaRiskPriorityPolicy();
  const asOfUtc = "2026-08-01T00:00:00.000Z";

  it("clamps an overdue snapshot deadline to zero minutes", () => {
    expect(policy.remainingMinutes("2026-07-31T23:58:30.000Z", asOfUtc)).toBe(0);
    expect(policy.remainingMinutes("2026-08-01T00:15:59.000Z", asOfUtc)).toBe(15);
  });

  it("sorts remaining time, numeric severity level, project and ticket ID", () => {
    const rows = [
      { ticketId: 4, projectCode: "PRJ-A", severityLevel: 1 },
      { ticketId: 3, projectCode: "PRJ-A", severityLevel: 1, remainingMinutes: 15 },
      { ticketId: 1, projectCode: "PRJ-Z", severityLevel: 2, remainingMinutes: 0 },
      { ticketId: 2, projectCode: "PRJ-A", severityLevel: 1, remainingMinutes: 0 },
      { ticketId: 5, projectCode: "PRJ-A", severityLevel: 1, remainingMinutes: 15 },
    ];

    expect(rows.sort((left, right) => policy.compare(left, right)).map((row) => row.ticketId))
      .toEqual([2, 1, 3, 5, 4]);
  });
});
