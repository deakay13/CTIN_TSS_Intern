import { SlaClockService, type ISlaCalendar } from "@features/tickets";

const openedAt = new Date("2026-07-22T00:00:00.000Z");

describe("SlaClockService", () => {
  it("calculates an always-on deadline from the policy target", () => {
    const service = new SlaClockService();

    const deadline = service.calculateDeadline({
      openedAt,
      targetMinutes: 90,
      calendar: { kind: "AlwaysOn" },
    });

    expect(deadline.toISOString()).toBe("2026-07-22T01:30:00.000Z");
  });

  it("delegates a business-hours deadline to the selected calendar", () => {
    const calendar: ISlaCalendar = {
      kind: "BusinessHours",
      addWorkingMinutes: jest.fn().mockReturnValue(new Date("2026-07-23T01:00:00.000Z")),
    };
    const service = new SlaClockService();

    const deadline = service.calculateDeadline({
      openedAt,
      targetMinutes: 60,
      calendar,
    });

    expect(calendar.addWorkingMinutes).toHaveBeenCalledWith(openedAt, 60);
    expect(deadline.toISOString()).toBe("2026-07-23T01:00:00.000Z");
  });

  it("excludes a paused interval from elapsed time", () => {
    const service = new SlaClockService();
    const paused = service.pause({ startedAt: openedAt, pausedMinutes: 0 }, new Date("2026-07-22T00:20:00.000Z"));
    const resumed = service.resume(paused, new Date("2026-07-22T00:50:00.000Z"));

    expect(service.getElapsedMinutes(resumed, new Date("2026-07-22T01:20:00.000Z"))).toBe(50);
  });

  it("reports on-track, risk, and breach at configured thresholds", () => {
    const service = new SlaClockService();

    expect(service.getState({ elapsedMinutes: 49, targetMinutes: 100, warningPercent: 50, riskPercent: 80 })).toBe("OnTrack");
    expect(service.getState({ elapsedMinutes: 50, targetMinutes: 100, warningPercent: 50, riskPercent: 80 })).toBe("OnTrack");
    expect(service.getState({ elapsedMinutes: 80, targetMinutes: 100, warningPercent: 50, riskPercent: 80 })).toBe("AtRisk");
    expect(service.getState({ elapsedMinutes: 100, targetMinutes: 100, warningPercent: 50, riskPercent: 80 })).toBe("Breached");
  });
});
