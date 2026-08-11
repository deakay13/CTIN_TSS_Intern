import type { ITicket } from "@features/tickets";
import { SlaMonitoringService, TicketSlaProjectionService } from "@features/supportSla";
import type { ISlaPolicy } from "@features/supportSla";

const policy: ISlaPolicy = {
  id: 501,
  code: "SLA-N-HIGH",
  supportProjectId: 101,
  severity: "High",
  calendarType: "AlwaysOn",
  responseMinutes: 30,
  warningPercent: 50,
  riskPercent: 80,
  revisionLabel: "1.0",
  version: 1,
  isActive: true,
};

const ticket: ITicket = {
  id: 11,
  ticketNumber: "TSS-202607-0011",
  source: "Portal",
  status: "InProgress",
  region: "North",
  summary: "Test SLA monitoring",
  requesterEmail: "customer@example.test",
  slaPolicyId: policy.id,
};

describe("SlaMonitoringService", () => {
  it("returns an at-risk alert at the policy threshold", () => {
    const projection = new TicketSlaProjectionService().start(
      policy,
      new Date("2026-07-22T00:00:00.000Z"),
      { kind: "AlwaysOn" },
    );
    const service = new SlaMonitoringService();

    const result = service.evaluate({ ...ticket, sla: projection }, new Date("2026-07-22T00:24:00.000Z"));

    expect(result.targets).toContainEqual(expect.objectContaining({
      target: "response",
      state: "AtRisk",
      elapsedPercent: 80,
    }));
    expect(result.alerts).toContainEqual(expect.objectContaining({
      ticketId: ticket.id,
      target: "response",
      state: "AtRisk",
      key: "11:response:AtRisk:1.0",
      policyRevisionLabel: "1.0",
      policyVersion: 1,
    }));
  });

  it("marks paused clocks without creating an alert", () => {
    const projectionService = new TicketSlaProjectionService();
    const projection = projectionService.pause(
      projectionService.start(policy, new Date("2026-07-22T00:00:00.000Z"), { kind: "AlwaysOn" }),
      "PendingCustomer",
      new Date("2026-07-22T00:20:00.000Z"),
    );

    const result = new SlaMonitoringService().evaluate(
      { ...ticket, status: "PendingCustomer", sla: projection },
      new Date("2026-07-22T01:00:00.000Z"),
    );

    expect(result.targets).toContainEqual(expect.objectContaining({ target: "response", state: "OnTrack" }));
    expect(result.alerts).toEqual([]);
  });

  it("uses the supplied business calendar to calculate elapsed SLA minutes", () => {
    const businessPolicy: ISlaPolicy = { ...policy, calendarType: "BusinessHours" };
    const calendar = {
      kind: "BusinessHours" as const,
      addWorkingMinutes: (startAt: Date, minutes: number) => new Date(startAt.getTime() + minutes * 60000),
      getWorkingMinutesBetween: () => 24,
    };
    const projection = new TicketSlaProjectionService().start(
      businessPolicy,
      new Date("2026-07-22T00:00:00.000Z"),
      calendar,
    );

    const result = new SlaMonitoringService().evaluate(
      { ...ticket, sla: projection },
      new Date("2026-07-23T00:00:00.000Z"),
      calendar,
    );

    expect(result.targets).toContainEqual(expect.objectContaining({
      target: "response",
      elapsedMinutes: 24,
      state: "AtRisk",
    }));
  });
});
