import {
  getTicketProjectServiceWindowState,
  isTicketProjectServiceActive,
} from "../../../../src/features/tickets/services/policies/TicketProjectServiceWindowPolicy";

describe("TicketProjectServiceWindowPolicy", () => {
  it("treats both service boundary dates as inclusive", () => {
    expect(getTicketProjectServiceWindowState("2026-08-30", "2026-08-30", new Date("2026-08-30T23:59:59.000Z")))
      .toBe("Active");
    expect(isTicketProjectServiceActive("2026-08-01", "2026-08-30", Date.parse("2026-08-30T12:00:00.000Z")))
      .toBe(true);
  });

  it("distinguishes projects that have not started from expired projects", () => {
    expect(getTicketProjectServiceWindowState("2026-09-01", "2026-09-30", new Date("2026-08-30T00:00:00.000Z")))
      .toBe("NotStarted");
    expect(getTicketProjectServiceWindowState("2026-07-01", "2026-08-29", new Date("2026-08-30T00:00:00.000Z")))
      .toBe("Expired");
  });

  it("rejects missing, malformed, or reversed service windows", () => {
    expect(getTicketProjectServiceWindowState(undefined, "2026-08-30", new Date("2026-08-30T00:00:00.000Z")))
      .toBe("Invalid");
    expect(getTicketProjectServiceWindowState("2026-02-30", "2026-08-30", new Date("2026-08-30T00:00:00.000Z")))
      .toBe("Invalid");
    expect(getTicketProjectServiceWindowState("2026-09-01", "2026-08-30", new Date("2026-08-30T00:00:00.000Z")))
      .toBe("Invalid");
  });
});
