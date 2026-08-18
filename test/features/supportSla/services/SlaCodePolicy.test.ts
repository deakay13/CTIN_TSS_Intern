import {
  normalizeSlaCode,
  SlaCodeAlreadyExistsError,
} from "@features/supportSla/services/SlaCodePolicy";

describe("SlaCodePolicy", () => {
  it("normalizes one stable SLA code", () => {
    expect(normalizeSlaCode(" sla-crit_1 ")).toBe("SLA-CRIT_1");
  });

  it("accepts a stable code without an SLA prefix", () => {
    expect(normalizeSlaCode(" customer-critical_1 ")).toBe("CUSTOMER-CRITICAL_1");
  });

  it("rejects invalid technical codes", () => {
    expect(() => normalizeSlaCode("crit 1")).toThrow("Mã SLA");
  });

  it("directs duplicate codes to the existing stable item", () => {
    expect(new SlaCodeAlreadyExistsError("sla-crit").message).toContain(
      "cập nhật item SLA hiện tại",
    );
  });
});
