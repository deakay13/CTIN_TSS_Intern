import {
  buildSlaCodeVersion,
  normalizeSlaCode,
} from "@features/supportSla/services/SlaCodeVersionPolicy";

describe("SlaCodeVersionPolicy", () => {
  it("normalizes code and builds the canonical CODE-VERSION key", () => {
    expect(normalizeSlaCode("  sla-crit_24x7 ")).toBe("SLA-CRIT_24X7");
    expect(buildSlaCodeVersion(" sla-crit ", 2)).toBe("SLA-CRIT-2");
  });

  it("rejects invalid code characters and non-positive versions", () => {
    expect(() => normalizeSlaCode("SLA CRIT")).toThrow(
      "Mã SLA chỉ gồm chữ, số",
    );
    expect(() => buildSlaCodeVersion("SLA-CRIT", 0)).toThrow(
      "VersionSLA phải là số nguyên dương",
    );
  });
});
