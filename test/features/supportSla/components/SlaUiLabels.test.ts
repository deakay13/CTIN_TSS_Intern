import { slaEventTypeLabel } from "@features/supportSla/components/SlaUiLabels";

describe("slaEventTypeLabel", () => {
  it("translates SLA event types for the event history", () => {
    expect(slaEventTypeLabel("SLA_STARTED")).toBe("Bắt đầu tính SLA");
    expect(slaEventTypeLabel("SLA_PAUSED")).toBe("Đã tạm dừng SLA");
    expect(slaEventTypeLabel("SLA_BREACHED")).toBe("SLA đã quá hạn");
  });
});
