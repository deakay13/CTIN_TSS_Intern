import ReportCustomerSlaPolicy from "../../../../src/features/reporting/domain/policies/ReportCustomerSlaPolicy";

describe("ReportCustomerSlaPolicy", () => {
  const ticket = (ticketId: number, ticketType: "Incident" | "Service Request" = "Incident") => ({
    ticketId,
    customerCode: "CUS-A",
    projectCode: "PRJ-A",
    ticketType,
    severityKey: "Critical",
  });

  it("keeps NotConfigured and missing actual times separate", () => {
    const rows = new ReportCustomerSlaPolicy().customerProject({
      tickets: [ticket(1)],
      ticketSla: [],
      rootCauseResponses: [],
    });

    expect(rows[0]).toMatchObject({
      ticketVolume: 1,
      slaMetCount: 0,
      slaBreachedCount: 0,
      slaNotConfiguredCount: 1,
      responseTimeMinutes: undefined,
      resolutionTimeMinutes: undefined,
    });
  });

  it("averages each stored actual independently, skips invalid values, and rounds to one decimal", () => {
    const rows = new ReportCustomerSlaPolicy().customerProject({
      tickets: [ticket(1), ticket(2), ticket(3), ticket(4)],
      ticketSla: [
        { ticketId: 1, status: "Met", responseTimeMinutes: 10, resolutionTimeMinutes: 20 },
        { ticketId: 2, status: "Met", responseTimeMinutes: 11, resolutionTimeMinutes: undefined },
        { ticketId: 3, status: "Met", responseTimeMinutes: -1, resolutionTimeMinutes: 40 },
        { ticketId: 4, status: "Met", responseTimeMinutes: Number.NaN, resolutionTimeMinutes: Number.POSITIVE_INFINITY },
      ],
      rootCauseResponses: [],
    });

    expect(rows[0]).toMatchObject({ responseTimeMinutes: 10.5, resolutionTimeMinutes: 30 });
  });

  it("limits Top dimensions to five, breaks ties by key, and does not manufacture Unknown", () => {
    const rows = new ReportCustomerSlaPolicy().customerProject({
      tickets: [
        ticket(1, "Service Request"), ticket(2, "Incident"), ticket(3, "Service Request"),
        ticket(4, "Incident"), ticket(5, "Incident"), ticket(6, "Service Request"),
        ticket(7, "Service Request"),
      ],
      ticketSla: [],
      rootCauseResponses: [
        { responseId: 1, ticketId: 1, submittedAt: "2026-07-01T00:00:00.000Z", category: "Zeta" },
        { responseId: 2, ticketId: 2, submittedAt: "2026-07-01T00:00:00.000Z", category: "Alpha" },
        { responseId: 3, ticketId: 3, submittedAt: "2026-07-01T00:00:00.000Z", category: "Beta" },
        { responseId: 4, ticketId: 4, submittedAt: "2026-07-01T00:00:00.000Z", category: "Delta" },
        { responseId: 5, ticketId: 5, submittedAt: "2026-07-01T00:00:00.000Z", category: "Alpha" },
        { responseId: 6, ticketId: 6, submittedAt: "2026-07-01T00:00:00.000Z", category: "Beta" },
        { responseId: 7, ticketId: 7, submittedAt: "2026-07-01T00:00:00.000Z", category: "Gamma" },
      ],
    });

    expect(rows[0].topTicketTypes).toEqual([
      { key: "Service Request", count: 4 }, { key: "Incident", count: 3 },
    ]);
    expect(rows[0].topRootCauses).toEqual([
      { key: "Alpha", count: 2 }, { key: "Beta", count: 2 },
      { key: "Delta", count: 1 }, { key: "Gamma", count: 1 },
      { key: "Zeta", count: 1 },
    ]);
    expect(rows[0].topRootCauses.map((item) => item.key)).not.toContain("Unknown");
  });

  it("counts only the latest valid RootCause response for each ticket", () => {
    const rows = new ReportCustomerSlaPolicy().customerProject({
      tickets: [ticket(1), ticket(2)],
      ticketSla: [],
      rootCauseResponses: [
        { responseId: 1, ticketId: 1, submittedAt: "2026-07-01T00:00:00.000Z", category: "Old" },
        { responseId: 2, ticketId: 1, submittedAt: "2026-07-02T00:00:00.000Z", category: "Latest" },
        { responseId: 3, ticketId: 2, submittedAt: "2026-07-02T00:00:00.000Z", category: "Lower id" },
        { responseId: 4, ticketId: 2, submittedAt: "2026-07-02T00:00:00.000Z", category: "Higher id" },
      ],
    });

    expect(rows[0].topRootCauses).toEqual([
      { key: "Higher id", count: 1 },
      { key: "Latest", count: 1 },
    ]);
  });

  it("keeps an OutOfScope Customer-only group separate and addressable by Customer", () => {
    const rows = new ReportCustomerSlaPolicy().customerProject({
      tickets: [
        ticket(1),
        { ticketId: 2, customerCode: "CUS-A", isOutOfScope: true, ticketType: "Incident", severityKey: "Normal" },
      ],
      ticketSla: [],
      rootCauseResponses: [],
    });

    expect(rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ grain: "CustomerProject", customerCode: "CUS-A", projectCode: "PRJ-A", ticketVolume: 1 }),
      expect.objectContaining({ grain: "Customer", customerCode: "CUS-A", projectCode: undefined, isOutOfScope: true, ticketVolume: 1 }),
    ]));
  });

  it("uses distinct TicketSLA rates per Asia/Ho_Chi_Minh day and keeps pre-cutover escalation unavailable", () => {
    const row = new ReportCustomerSlaPolicy().timeline({
      fromInclusiveUtc: "2026-07-29T17:00:00.000Z",
      toExclusiveUtc: "2026-07-30T17:00:00.000Z",
      ticketSla: [
        { ticketSlaId: 1, ticketId: 1, severityKey: "Critical", slaDefinitionKey: "SLA-01:v1", startedAt: "2026-07-29T16:59:00.000Z" },
        { ticketSlaId: 2, ticketId: 2, severityKey: "Critical", slaDefinitionKey: "SLA-01:v1", startedAt: "2026-07-29T17:00:00.000Z" },
      ],
      events: [
        { id: 1, ticketSlaId: 1, occurredAt: "2026-07-29T18:00:00.000Z", eventType: "WARN" },
        { id: 2, ticketSlaId: 1, occurredAt: "2026-07-29T19:00:00.000Z", eventType: "WARN" },
        { id: 3, ticketSlaId: 2, occurredAt: "2026-07-29T20:00:00.000Z", eventType: "BREACH" },
      ],
      escalations: [{ id: 4, ticketSlaId: 1, occurredAt: "2026-07-29T21:00:00.000Z" }],
    })[0];

    expect(row).toMatchObject({ day: "2026-07-30", eligibleTicketSlaCount: 2, warning: { eventCount: 2, affectedTicketSlaCount: 1, rate: 0.5 }, breach: { eventCount: 1, affectedTicketSlaCount: 1, rate: 0.5 }, escalation: { availability: "unavailable", rate: null } });
  });
});
