import {
  normalizeSlaCode,
  SlaCodeAlreadyExistsError,
} from "@features/supportSla/services/SlaCodePolicy";

describe("SlaCodePolicy", () => {
  it("normalizes one stable SLA code", () => {
    expect(normalizeSlaCode(" sla-crit_1 ")).toBe("sla-crit_1");
  });

  it("accepts codes without a technical-character restriction", () => {
    expect(normalizeSlaCode("  VNPT-Bảo hành-Mức Nghiêm trọng-A-2h  "))
      .toBe("VNPT-Bảo hành-Mức Nghiêm trọng-A-2h");
  });

  it("rejects blank codes", () => {
    expect(() => normalizeSlaCode("   ")).toThrow("Mã SLA");
  });

  it("directs duplicate codes to the existing stable item", () => {
    expect(new SlaCodeAlreadyExistsError("sla-crit").message).toContain(
      "cập nhật item SLA hiện tại",
    );
  });
});
