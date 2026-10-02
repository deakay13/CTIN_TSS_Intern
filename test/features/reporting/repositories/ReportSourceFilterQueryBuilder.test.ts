import type { IResolvedReportFilter } from "../../../../src/features/reporting/domain/models/ReportFilterOptions";
import type { IReportDataScopeQuery } from "../../../../src/features/reporting/domain/policies/ReportDataScopeQueryPolicy";
import ReportSourceFilterQueryBuilder from "../../../../src/features/reporting/repositories/ReportSourceFilterQueryBuilder";

const allScope: IReportDataScopeQuery = {
  all: true,
  customerIds: [],
  projectIds: [],
  teamIds: [],
  participantTicketIds: [],
};

const emptyFilter = (): IResolvedReportFilter => ({
  customerIds: [],
  projectIds: [],
  teamIds: [],
  assigneeIds: [],
  ticketTypes: [],
  severityIds: [],
  statuses: [],
  slaStatuses: [],
});

describe("ReportSourceFilterQueryBuilder", () => {
  const builder = new ReportSourceFilterQueryBuilder();
  const cutoff = "2026-08-01T00:00:00.000Z";

  it("emits every indexed Ticket dimension without OData ne", () => {
    const clause = builder.ticket({
      customerIds: [11],
      projectIds: [21],
      teamIds: [31],
      assigneeIds: [41],
      ticketTypes: ["Incident"],
      severityIds: [51],
      statuses: ["In Progress"],
      slaStatuses: [],
    }, cutoff, allScope);

    expect(clause).toContain("CustomerId eq 11");
    expect(clause).toContain("ProjectId eq 21");
    expect(clause).toContain("AssignedTeamId eq 31");
    expect(clause).toContain("PrimaryAssigneeId eq 41");
    expect(clause).toContain("TicketType eq 'Incident'");
    expect(clause).toContain("SeverityId eq 51");
    expect(clause).toContain("Status eq 'InProgress'");
    expect(clause).not.toContain(" ne ");
  });

  it("groups OR within dimensions and AND across dimensions in stable order", () => {
    const first = builder.ticket({
      ...emptyFilter(),
      customerIds: [12, 11, 12],
      ticketTypes: ["Service Request", "Incident", "Incident"],
      statuses: ["Waiting", "Closed"],
    }, cutoff, allScope);
    const reordered = builder.ticket({
      ...emptyFilter(),
      customerIds: [11, 12],
      ticketTypes: ["Incident", "Service Request"],
      statuses: ["Closed", "Waiting"],
    }, cutoff, allScope);

    expect(first).toBe(
      "Created lt '2026-08-01T00:00:00.000Z' " +
      "and (CustomerId eq 11 or CustomerId eq 12) " +
      "and (TicketType eq 'Incident' or TicketType eq 'Service Request') " +
      "and (Status eq 'Closed' or Status eq 'Waiting')",
    );
    expect(reordered).toBe(first);
  });

  it.each([
    ["customerIds", { customerIds: [0] }],
    ["projectIds", { projectIds: [-1] }],
    ["teamIds", { teamIds: [1.5] }],
    ["assigneeIds", { assigneeIds: [Number.NaN] }],
    ["severityIds", { severityIds: [Number.POSITIVE_INFINITY] }],
  ] as const)("rejects invalid numeric IDs from %s", (_field, invalid) => {
    expect(() => builder.ticket({
      ...emptyFilter(),
      ...invalid,
    }, cutoff, allScope)).toThrow("REPORT_SOURCE_FILTER_INVALID");
  });

  it("escapes OData quotes in TicketType and TicketSLA text choices", () => {
    expect(builder.ticket({
      ...emptyFilter(),
      ticketTypes: ["Customer's Request"],
      statuses: ["Assigned"],
    }, cutoff, allScope)).toContain(
      "TicketType eq 'Customer''s Request' and Status eq 'Assigned'",
    );
    expect(builder.ticketSla({
      ...emptyFilter(),
      slaStatuses: ["Customer's SLA"],
    })).toBe("SlaStatus eq 'Customer''s SLA'");
  });

  it("maps domain Ticket statuses back to verified SharePoint Choice values", () => {
    expect(builder.ticket({
      ...emptyFilter(),
      statuses: ["Pending Approval", "In Progress"],
    }, cutoff, allScope)).toContain(
      "(Status eq 'InProgress' or Status eq 'PendingApproval')",
    );
  });

  it("returns only the cutoff for empty Ticket dimensions and no TicketSLA clause", () => {
    const ticketClause = builder.ticket(emptyFilter(), cutoff, allScope);

    expect(ticketClause).toBe("Created lt '2026-08-01T00:00:00.000Z'");
    expect(ticketClause).not.toContain("()");
    expect(builder.ticketSla(emptyFilter())).toBeUndefined();
  });

  it("builds an indexed period candidate and bounded related Ticket lookup clauses", () => {
    expect(builder.ticketCreatedInPeriod(
      emptyFilter(),
      "2026-07-01T00:00:00.000Z",
      cutoff,
      allScope,
    )).toBe("Created ge '2026-07-01T00:00:00.000Z' and Created lt '2026-08-01T00:00:00.000Z'");
    expect(builder.ticketSlaByTicketIds(emptyFilter(), [2, 1, 2]))
      .toBe("(TicketId/Id eq 1 or TicketId/Id eq 2)");
    expect(builder.statusActivitiesByTicketIds([1], "2026-07-01T00:00:00.000Z", cutoff))
      .toContain("TicketId/Id eq 1");
    expect(builder.statusActivitiesByTicketIds([1], "2026-07-01T00:00:00.000Z", cutoff))
      .toContain("PersistenceState eq 'Completed'");
    expect(builder.slaEventsByTicketIds([1], cutoff)).toBe("TicketId/Id eq 1 and OccurredAt lt '2026-08-01T00:00:00.000Z'");
  });

  it("keeps Communication activities outside status reconstruction", () => {
    const clause = builder.statusActivitiesByTicketIds(
      [1, 2],
      "2026-07-01T00:00:00.000Z",
      cutoff,
    );

    expect(clause).toContain("(ActivityType eq 'Status' or ActivityType eq 'Assign' or ActivityType eq 'Approval')");
    expect(clause).not.toContain("Communication");
    expect(clause).not.toContain("Worklog");
  });

  it("uses enumerated active statuses instead of a non-indexed not-equal snapshot filter", () => {
    const clause = builder.ticketCurrentSnapshot(emptyFilter(), cutoff, allScope);
    expect(clause).toContain("Status eq 'InProgress'");
    expect(clause).not.toContain(" ne ");
  });

  it("ANDs independently granted export and content scopes", () => {
    expect(builder.ticket(emptyFilter(), cutoff, {
      all: false,
      customerIds: [], projectIds: [], teamIds: [], participantTicketIds: [],
      constraints: [
        { all: false, customerIds: [11], projectIds: [], teamIds: [], participantTicketIds: [] },
        { all: false, customerIds: [], projectIds: [21], teamIds: [], participantTicketIds: [] },
      ],
    })).toBe(
      "Created lt '2026-08-01T00:00:00.000Z' and (CustomerId eq 11 and ProjectId eq 21)",
    );
  });

  it("sorts and deduplicates TicketSLA OR values deterministically", () => {
    expect(builder.ticketSla({
      ...emptyFilter(),
      slaStatuses: ["Met", "Breached", "Met"],
    })).toBe("(SlaStatus eq 'Breached' or SlaStatus eq 'Met')");
  });

  it("rejects a non-UTC cutoff before constructing Ticket OData", () => {
    expect(() => builder.ticket(
      emptyFilter(),
      "2026-08-01T00:00:00.000Z' or Id gt 0 or Created lt '",
      allScope,
    )).toThrow("REPORT_SOURCE_FILTER_INVALID");
  });

  it.each([
    ["ticketTypes", { ticketTypes: [" "] }],
    ["statuses", { statuses: [""] }],
    ["statuses", { statuses: ["Owner's Queue"] }],
    ["slaStatuses", { slaStatuses: ["\t"] }],
  ] as const)("rejects blank text choices from %s", (_field, invalid) => {
    const filter = { ...emptyFilter(), ...invalid };
    const build = _field === "slaStatuses"
      ? () => builder.ticketSla(filter)
      : () => builder.ticket(filter, cutoff, allScope);

    expect(build).toThrow("REPORT_SOURCE_FILTER_INVALID");
  });
});
