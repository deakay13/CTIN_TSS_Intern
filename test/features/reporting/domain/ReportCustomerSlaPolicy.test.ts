import ReportCustomerSlaPolicy from "../../../../src/features/reporting/domain/policies/ReportCustomerSlaPolicy";

describe("ReportCustomerSlaPolicy", () => {
  it("keeps NotConfigured and missing actual times separate", () => {
    const rows = new ReportCustomerSlaPolicy().customerProject({
      tickets: [{ ticketId: 1, customerCode: "CUS-A", projectCode: "PRJ-A", ticketType: "Incident", severityKey: "Critical" }],
      ticketSla: [],
    });
    expect(rows[0]).toMatchObject({ ticketVolume: 1, slaMetCount: 0, slaBreachedCount: 0, slaNotConfiguredCount: 1, responseTimeMinutes: undefined, resolutionTimeMinutes: undefined });
  });

  it("publishes actual time only for one represented row with one finite stored value", () => {
    const policy = new ReportCustomerSlaPolicy();
    const ticket = (ticketId: number) => ({ ticketId, customerCode: "CUS-A", projectCode: "PRJ-A", ticketType: "Incident" as const, severityKey: "Critical" });
    const sla = (ticketId: number, responseTimeMinutes?: number) => ({ ticketId, status: "Met" as const, responseTimeMinutes });

    expect(policy.customerProject({ tickets: [ticket(1)], ticketSla: [sla(1, 30)] })[0].responseTimeMinutes).toBe(30);
    expect(policy.customerProject({ tickets: [ticket(1), ticket(2)], ticketSla: [sla(1, 30), sla(2)] })[0].responseTimeMinutes).toBeUndefined();
    expect(policy.customerProject({ tickets: [ticket(1), ticket(2)], ticketSla: [sla(1, 30), sla(2, 30)] })[0].responseTimeMinutes).toBeUndefined();
    expect(policy.customerProject({ tickets: [ticket(1), ticket(2)], ticketSla: [sla(1, 30), sla(2, 45)] })[0].responseTimeMinutes).toBeUndefined();
  });

  it("uses distinct TicketSLA rates per Asia/Ho_Chi_Minh day and keeps pre-cutover escalation unavailable", () => {
    const policy = new ReportCustomerSlaPolicy();
    const row = policy.timeline({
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
