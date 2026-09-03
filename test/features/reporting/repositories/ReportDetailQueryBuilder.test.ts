import ReportDetailQueryBuilder from "../../../../src/features/reporting/repositories/ReportDetailQueryBuilder";
import { query, resolvedFilter } from "../helpers/reportPhase2Fixtures";

describe("ReportDetailQueryBuilder", () => {
  it("builds a scoped metric drill-down without ne or a broad page", () => {
    const filter = new ReportDetailQueryBuilder().ticket(
      resolvedFilter,
      query.dateRange.toExclusive,
    );
    expect(filter).toContain(`Created lt '${query.dateRange.toExclusive}'`);
    expect(filter).not.toContain(" ne ");
  });

  it("filters Ticket SLA rows by their Ticket lookup IDs", () => {
    expect(new ReportDetailQueryBuilder().ticketSlaIds([7, 3, 7]))
      .toBe("(TicketId/Id eq 3 or TicketId/Id eq 7)");
  });

  it("maps domain Ticket status filters to raw SharePoint Choice values", () => {
    expect(new ReportDetailQueryBuilder().ticket({
      ...resolvedFilter,
      statuses: ["In Progress", "Pending Approval"],
    }, query.dateRange.toExclusive)).toContain(
      "(Status eq 'InProgress' or Status eq 'PendingApproval')",
    );
  });

  it("builds date-bounded stored SLA event and escalation filters for scoped Ticket IDs", () => {
    const builder = new ReportDetailQueryBuilder();
    const events = builder.slaTimelineEvents(
      [2, 1, 2],
      query.dateRange.fromInclusive,
      query.dateRange.toExclusive,
    );
    const escalations = builder.slaEscalations(
      [2, 1, 2],
      query.dateRange.fromInclusive,
      query.dateRange.toExclusive,
    );

    expect(events).toContain(`OccurredAt ge '${query.dateRange.fromInclusive}'`);
    expect(events).toContain(`OccurredAt lt '${query.dateRange.toExclusive}'`);
    expect(events).toContain("EventType eq 'WARN'");
    expect(events).toContain("(TicketId/Id eq 1 or TicketId/Id eq 2)");
    expect(escalations).toContain("SourceModule eq 'SLA'");
    expect(escalations).toContain("Status eq 'Sent'");
    expect(escalations).toContain("ActionType eq 'L1'");
    expect(escalations).toContain("(TicketId/Id eq 1 or TicketId/Id eq 2)");
    expect(events).not.toContain(" ne ");
    expect(escalations).not.toContain(" ne ");
  });

  it("keeps Communication evidence outside workload facts", () => {
    const clause = new ReportDetailQueryBuilder().worklogs(
      [2, 1],
      query.dateRange.fromInclusive,
      query.dateRange.toExclusive,
    );

    expect(clause).toContain("ActivityType eq 'Worklog'");
    expect(clause).toContain("ActivityType eq 'WorklogCorrection'");
    expect(clause).not.toContain("Communication");
  });
});
