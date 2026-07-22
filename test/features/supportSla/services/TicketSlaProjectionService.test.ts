import type { ISlaPolicy } from "@features/supportCatalog";
import TicketSlaProjectionService from "@features/supportSla/services/TicketSlaProjectionService";

const policy: ISlaPolicy = {
  id: 91,
  code: "SLA-N-HIGH",
  supportProjectId: 7,
  severity: "High",
  calendarType: "AlwaysOn",
  responseMinutes: 30,
  resolutionMinutes: 120,
  warningPercent: 50,
  riskPercent: 80,
  version: 3,
  isActive: true,
};

describe("TicketSlaProjectionService", () => {
  it("pins the policy version and projects every configured target deadline", () => {
    const service = new TicketSlaProjectionService();
    const openedAt = new Date("2026-07-22T00:00:00.000Z");

    const projection = service.start(policy, openedAt, { kind: "AlwaysOn" });

    expect(projection.policy).toEqual({
      id: 91,
      code: "SLA-N-HIGH",
      version: 3,
      warningPercent: 50,
      riskPercent: 80,
    });
    expect(projection.clocks.response?.dueAt).toEqual(new Date("2026-07-22T00:30:00.000Z"));
    expect(projection.clocks.resolution?.dueAt).toEqual(new Date("2026-07-22T02:00:00.000Z"));
  });

  it("pauses and resumes each configured clock for a pending ticket state", () => {
    const service = new TicketSlaProjectionService();
    const projection = service.start(policy, new Date("2026-07-22T00:00:00.000Z"), { kind: "AlwaysOn" });
    const pausedAt = new Date("2026-07-22T00:10:00.000Z");

    const paused = service.pause(projection, "PendingVendor", pausedAt);
    const resumed = service.resume(paused, new Date("2026-07-22T00:40:00.000Z"));

    expect(paused.pauseReason).toBe("PendingVendor");
    expect(paused.clocks.response?.clock.pausedAt).toEqual(pausedAt);
    expect(resumed.pauseReason).toBeUndefined();
    expect(resumed.clocks.response?.clock.pausedAt).toBeUndefined();
    expect(resumed.clocks.response?.dueAt).toEqual(new Date("2026-07-22T01:00:00.000Z"));
  });

  it("uses business minutes rather than wall time when resuming a business-hours clock", () => {
    const service = new TicketSlaProjectionService();
    const businessPolicy: ISlaPolicy = { ...policy, calendarType: "BusinessHours" };
    const calendar = {
      kind: "BusinessHours" as const,
      addWorkingMinutes: (startAt: Date, minutes: number) => new Date(startAt.getTime() + minutes * 60000),
      getWorkingMinutesBetween: () => 15,
    };
    const projection = service.start(businessPolicy, new Date("2026-07-22T00:00:00.000Z"), calendar);
    const paused = service.pause(projection, "PendingVendor", new Date("2026-07-22T00:10:00.000Z"));

    const resumed = service.resume(paused, new Date("2026-07-22T01:10:00.000Z"), calendar);

    expect(resumed.clocks.response?.dueAt).toEqual(new Date("2026-07-22T00:45:00.000Z"));
  });
});
