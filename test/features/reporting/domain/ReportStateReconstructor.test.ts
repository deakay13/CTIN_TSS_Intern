import type {
  IReportSlaEventFact,
  IReportStatusActivityFact,
  IReportTicketFact,
  IReportTicketSlaFact,
} from "../../../../src/features/reporting/domain/models/ReportFacts";
import ReportStateReconstructor from "../../../../src/features/reporting/domain/policies/ReportStateReconstructor";

const ticket = (overrides: Partial<IReportTicketFact> = {}): IReportTicketFact => ({
  id: 17,
  ticketCode: "TKT-17",
  createdAt: "2026-07-01T00:00:00.000Z",
  currentStatus: "Closed",
  customerId: 11,
  projectId: 21,
  ticketType: "Incident",
  severityCode: "Normal",
  ...overrides,
});

const statusActivity = (overrides: Partial<IReportStatusActivityFact> = {}): IReportStatusActivityFact => ({
  id: 1,
  ticketId: 17,
  occurredAt: "2026-08-02T09:00:00.000Z",
  previousStatus: "In Progress",
  newStatus: "Closed",
  ...overrides,
});

const slaEvent = (overrides: Partial<IReportSlaEventFact> = {}): IReportSlaEventFact => ({
  id: 1,
  ticketId: 17,
  occurredAt: "2026-07-01T00:00:00.000Z",
  eventType: "START",
  ...overrides,
});

describe("ReportStateReconstructor", () => {
  const cutoff = "2026-07-31T17:00:00.000Z";
  const buildStartedAt = "2026-08-03T00:00:00.000Z";

  it("builds one typed cutoff snapshot for Ticket and SLA state", () => {
    const reconstructor = new ReportStateReconstructor();
    const ticketSla: IReportTicketSlaFact = {
      id: 31,
      ticketId: 17,
      currentStatus: "Breached",
    };

    const snapshot = reconstructor.reconstructCutoffState({
      tickets: [ticket()],
      ticketSla: [ticketSla],
      statusActivities: [statusActivity()],
      slaEvents: [slaEvent({ eventType: "WARN" })],
      cutoff,
      buildStartedAt,
    });

    expect(snapshot.ticketStatusByTicketId.get(17)).toBe("In Progress");
    expect(snapshot.slaStatusByTicketId.get(17)).toBe("At Risk");
  });

  it("rewinds a ticket closed after the cutoff to its in-progress state", () => {
    const reconstructor = new ReportStateReconstructor();

    expect(reconstructor.reconstructTicketStatus(
      ticket(),
      [statusActivity()],
      cutoff,
      buildStartedAt,
    )).toBe("In Progress");
  });

  it.each([
    ["customerId", { customerId: 0 }],
    ["projectId", { projectId: 1.5 }],
    ["assignedTeamId", { assignedTeamId: -1 }],
    ["primaryAssigneeId", { primaryAssigneeId: Number.NaN }],
    ["ticketType", { ticketType: "Problem" as never }],
  ] as const)("rejects an invalid Task 4 Ticket fact %s", (_field, invalid) => {
    const reconstructor = new ReportStateReconstructor();

    expect(() => reconstructor.reconstructTicketStatus(
      ticket(invalid),
      [],
      cutoff,
      buildStartedAt,
    )).toThrow("REPORT_STATE_SCHEMA_INVALID");
  });

  it.each(["Software", "Service Request"] as const)("accepts valid optional Task 4 Ticket IDs and %s type", (ticketType) => {
    const reconstructor = new ReportStateReconstructor();

    expect(reconstructor.reconstructTicketStatus(
      ticket({
        assignedTeamId: 31,
        primaryAssigneeId: 41,
        ticketType,
      }),
      [],
      cutoff,
      buildStartedAt,
    )).toBe("Closed");
  });

  it("accepts an OutOfScope Ticket with optional Customer-only scope", () => {
    const reconstructor = new ReportStateReconstructor();

    expect(reconstructor.reconstructTicketStatus(
      ticket({
        customerId: 11,
        projectId: undefined,
        serialNumber: "UNKNOWN-SN-CUSTOMER",
        scopeResolutionState: "OutOfScope",
      }),
      [],
      cutoff,
      buildStartedAt,
    )).toBe("Closed");

    expect(reconstructor.reconstructTicketStatus(
      ticket({
        customerId: undefined,
        projectId: undefined,
        scopeResolutionState: "OutOfScope",
      }),
      [],
      cutoff,
      buildStartedAt,
    )).toBe("Closed");
  });

  it("keeps a ticket closed before the cutoff closed and treats a reopened ticket as open", () => {
    const reconstructor = new ReportStateReconstructor();
    const closedBeforeCutoff = ticket({ currentStatus: "Closed" });
    const reopenedTicket = ticket({ id: 18, ticketCode: "TKT-18", currentStatus: "In Progress" });

    expect(reconstructor.reconstructTicketStatus(
      closedBeforeCutoff,
      [statusActivity({ occurredAt: "2026-07-30T10:00:00.000Z", previousStatus: "In Progress", newStatus: "Closed" })],
      cutoff,
      buildStartedAt,
    )).toBe("Closed");
    expect(reconstructor.reconstructTicketStatus(
      reopenedTicket,
      [
        statusActivity({ id: 3, ticketId: 18, occurredAt: "2026-07-31T10:00:00.000Z", previousStatus: "Closed", newStatus: "In Progress" }),
        statusActivity({ id: 2, ticketId: 18, occurredAt: "2026-07-30T10:00:00.000Z", previousStatus: "In Progress", newStatus: "Closed" }),
      ],
      cutoff,
      buildStartedAt,
    )).toBe("In Progress");
  });

  it("rejects a status activity chain that cannot be reversed", () => {
    const reconstructor = new ReportStateReconstructor();

    expect(() => reconstructor.reconstructTicketStatus(
      ticket(),
      [statusActivity({ newStatus: "Resolved" })],
      cutoff,
      buildStartedAt,
    )).toThrow("REPORT_STATE_CHAIN_INVALID");
  });

  it("uses descending activity IDs to reverse same-time ticket transitions", () => {
    const reconstructor = new ReportStateReconstructor();

    expect(reconstructor.reconstructTicketStatus(
      ticket(),
      [
        statusActivity({ id: 1, occurredAt: "2026-08-02T09:00:00.000Z", previousStatus: "Assigned", newStatus: "In Progress" }),
        statusActivity({ id: 2, occurredAt: "2026-08-02T09:00:00.000Z", previousStatus: "In Progress", newStatus: "Closed" }),
      ],
      cutoff,
      buildStartedAt,
    )).toBe("Assigned");
  });

  it("ignores status activities after the build snapshot", () => {
    const reconstructor = new ReportStateReconstructor();

    expect(reconstructor.reconstructTicketStatus(
      ticket(),
      [statusActivity({ occurredAt: "2026-08-03T00:00:00.001Z", previousStatus: "Assigned", newStatus: "Closed" })],
      cutoff,
      buildStartedAt,
    )).toBe("Closed");
  });

  it("maps the latest SLA state-changing event before the cutoff", () => {
    const reconstructor = new ReportStateReconstructor();

    expect(reconstructor.reconstructSlaStatus(17, [slaEvent({ eventType: "START" })], cutoff)).toBe("On Track");
    expect(reconstructor.reconstructSlaStatus(17, [slaEvent({ eventType: "WARN" })], cutoff)).toBe("At Risk");
    expect(reconstructor.reconstructSlaStatus(17, [slaEvent({ eventType: "BREACH" })], cutoff)).toBe("Breached");
    expect(reconstructor.reconstructSlaStatus(17, [slaEvent({ eventType: "MET" })], cutoff)).toBe("Met");
  });

  it("ignores pause and resume while retaining the latest state-changing SLA status", () => {
    const reconstructor = new ReportStateReconstructor();

    expect(reconstructor.reconstructSlaStatus(17, [
      slaEvent({ id: 1, eventType: "START", occurredAt: "2026-07-01T00:00:00.000Z" }),
      slaEvent({ id: 2, eventType: "WARN", occurredAt: "2026-07-02T00:00:00.000Z" }),
      slaEvent({ id: 3, eventType: "PAUSE", occurredAt: "2026-07-03T00:00:00.000Z" }),
      slaEvent({ id: 4, eventType: "RESUME", occurredAt: "2026-07-04T00:00:00.000Z" }),
    ], cutoff)).toBe("At Risk");
  });

  it("uses ascending SLA event IDs when state-changing events have the same time", () => {
    const reconstructor = new ReportStateReconstructor();

    expect(reconstructor.reconstructSlaStatus(17, [
      slaEvent({ id: 1, occurredAt: "2026-07-02T00:00:00.000Z", eventType: "START" }),
      slaEvent({ id: 2, occurredAt: "2026-07-02T00:00:00.000Z", eventType: "WARN" }),
    ], cutoff)).toBe("At Risk");
  });

  it("excludes SLA events exactly at the cutoff", () => {
    const reconstructor = new ReportStateReconstructor();

    expect(reconstructor.reconstructSlaStatus(17, [
      slaEvent({ id: 1, occurredAt: "2026-07-30T00:00:00.000Z", eventType: "START" }),
      slaEvent({ id: 2, occurredAt: cutoff, eventType: "WARN" }),
    ], cutoff)).toBe("On Track");
  });

  it("fails instead of using a current SLA value when historical SLA history is absent", () => {
    const reconstructor = new ReportStateReconstructor();

    expect(() => reconstructor.reconstructSlaStatus(17, [], cutoff)).toThrow("REPORT_SLA_HISTORY_MISSING");
  });
});
