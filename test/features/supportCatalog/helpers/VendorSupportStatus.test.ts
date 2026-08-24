import {
  getVendorSupportStatus,
  getVendorSupportStatusPresentation,
} from "../../../../src/features/supportCatalog/helpers/VendorSupportStatus";

describe("VendorSupportStatus", () => {
  const today = new Date(2026, 0, 10, 12, 0, 0);

  it("mirrors the Excel VendorWarning formula at each boundary", () => {
    expect(getVendorSupportStatus(undefined, today)).toBe("SERVICE NOT PURCHASED");
    expect(getVendorSupportStatus(new Date(2026, 0, 10), today)).toBe("EXPIRED");
    expect(getVendorSupportStatus(new Date(2026, 0, 11), today)).toBe("WARNING");
    expect(getVendorSupportStatus(new Date(2026, 1, 24), today)).toBe("WARNING");
    expect(getVendorSupportStatus(new Date(2026, 1, 25), today)).toBe("ACTIVE");
  });

  it("keeps the Excel result code while presenting a Vietnamese label", () => {
    expect(getVendorSupportStatusPresentation("WARNING").label).toBe(
      "Sắp hết hạn",
    );
  });
});
