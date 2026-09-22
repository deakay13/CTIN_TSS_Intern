import {
  slaEventTypeLabel,
  slaSeverityLabel,
  slaStateLabel,
} from "@features/supportSla/components/SlaUiLabels";

describe("slaEventTypeLabel", () => {
  it("translates SLA event types for the event history", () => {
    expect(slaEventTypeLabel("SLA_STARTED")).toBe("Bắt đầu tính SLA");
    expect(slaEventTypeLabel("SLA_PAUSED")).toBe("Đã tạm dừng SLA");
    expect(slaEventTypeLabel("SLA_BREACHED")).toBe("SLA đã quá hạn");
  });

  it("uses the standard SLA state labels", () => {
    expect(slaStateLabel("OnTrack")).toBe("Đang đúng hạn");
    expect(slaStateLabel("AtRisk")).toBe("Có nguy cơ quá hạn");
    expect(slaStateLabel("Breached")).toBe("Đã quá hạn");
    expect(slaStateLabel("Met")).toBe("Đạt SLA");
  });

  it("keeps the SharePoint severity value unchanged", () => {
    expect(slaSeverityLabel("Medium")).toBe("Medium");
    expect(slaSeverityLabel("ASK A QUESTION")).toBe("ASK A QUESTION");
  });
});
