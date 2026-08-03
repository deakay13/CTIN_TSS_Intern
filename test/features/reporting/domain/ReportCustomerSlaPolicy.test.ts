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

  it("counts only stored event types and exposes no invented ratio", () => {
    const policy = new ReportCustomerSlaPolicy();
    const events = ["WARN", "BREACH", "PAUSE", "RESUME"].map((eventType, index) => ({ id: index + 1, ticketId: 1, severityKey: "Critical", slaDefinitionKey: "SLA-01:v1", eventType: eventType as "WARN" | "BREACH" | "PAUSE" | "RESUME" }));
    const row = policy.timeline(events, [{ ticketId: 1, severityKey: "Critical", slaDefinitionKey: "SLA-01:v1" }])[0];
    expect(row).toMatchObject({ warningCount: 1, breachCount: 1, pauseCount: 1, resumeCount: 1, escalationCount: 1 });
    expect(row).not.toHaveProperty("ratio");
  });
});
