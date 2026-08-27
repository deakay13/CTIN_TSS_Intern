import { CustomerServiceWarningPolicy } from "@features/supportCatalog/policies/CustomerServiceWarningPolicy";

describe("CustomerServiceWarningPolicy", () => {
  const today = new Date(2026, 7, 26);

  it.each([
    ["SERVICE NOT PURCHASED", undefined],
    ["EXPIRED", new Date(2026, 7, 26)],
    ["WARNING", new Date(2026, 9, 10)],
    ["ACTIVE", new Date(2026, 9, 11)],
  ])("returns %s when the end date is %p", (expected, endDate) => {
    expect(CustomerServiceWarningPolicy.calculate(endDate, today)).toBe(expected);
  });
});
