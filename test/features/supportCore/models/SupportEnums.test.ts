import {
  SUPPORT_LEVELS,
  SUPPORT_REGIONS,
  TICKET_STATUSES,
  formatTicketTypeDisplay,
  formatSlaStateDisplay,
  isTicketStatus,
  ticketTypeAllowsMissingSerial,
  ticketTypeAllowsRma,
} from "@features/supportCore";

describe("support core vocabulary", () => {
  it("defines the three operating regions and L1/L2/L3 support levels", () => {
    expect(SUPPORT_REGIONS).toEqual(["All", "North", "Central", "South"]);
    expect(SUPPORT_LEVELS).toEqual(["L1", "L2", "L3"]);
  });

  it("accepts only configured ticket statuses", () => {
    expect(TICKET_STATUSES).toContain("New");
    expect(TICKET_STATUSES).toContain("Closed");
    expect(isTicketStatus("InProgress")).toBe(true);
    expect(isTicketStatus("Unknown")).toBe(false);
  });

  it("maps canonical Ticket types and applies the serial/RMA policies", () => {
    expect(formatTicketTypeDisplay("Software")).toBe("Phần mềm");
    expect(formatTicketTypeDisplay("Service Request")).toBe("Dịch vụ");
    expect(ticketTypeAllowsMissingSerial("Software")).toBe(true);
    expect(ticketTypeAllowsMissingSerial(" Service Request ")).toBe(true);
    expect(ticketTypeAllowsMissingSerial("Incident")).toBe(false);
    expect(ticketTypeAllowsRma("Incident")).toBe(true);
    expect(ticketTypeAllowsRma("Software")).toBe(false);
    expect(ticketTypeAllowsRma("Service Request")).toBe(false);
    expect(ticketTypeAllowsRma(undefined)).toBe(false);
    expect(ticketTypeAllowsRma("Problem")).toBe(false);
  });

  it.each([
    ["NotStarted", "Chưa bắt đầu"],
    ["On Track", "Đang đúng hạn"],
    ["AtRisk", "Có nguy cơ quá hạn"],
    ["Breached", "Đã quá hạn"],
    ["Met", "Đạt SLA"],
    ["NotConfigured", "Chưa cấu hình"],
    ["Not Configured", "Chưa cấu hình"],
  ])("formats SLA state %s as the standard Vietnamese label", (state, expected) => {
    expect(formatSlaStateDisplay(state)).toBe(expected);
  });
});
