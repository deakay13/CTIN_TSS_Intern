import { SupportProjectQueryBuilder } from "@features/supportCatalog/repositories/SupportProjectQueryBuilder";

describe("SupportProjectQueryBuilder", () => {
  const now = new Date(2026, 7, 26);
  const todayEnd = new Date(2026, 7, 26, 23, 59, 59, 999).toISOString();

  it.each([
    ["active", `(IsActive eq 1 and ServiceStartDate le datetime'${todayEnd}' and ServiceEndDate gt datetime'${todayEnd}')`],
    ["inactive", `((IsActive eq 0 and ServiceEndDate gt datetime'${todayEnd}') or (IsActive eq 1 and ServiceStartDate gt datetime'${todayEnd}' and ServiceEndDate gt datetime'${todayEnd}'))`],
    ["expired", `ServiceEndDate le datetime'${todayEnd}'`],
  ] as const)("filters %s projects from Service dates", (status, expected) => {
    expect(SupportProjectQueryBuilder.buildPageFilter({ pageSize: 20, status }, undefined, now)).toBe(expected);
  });

  it("selects the explicit Project active flag", () => {
    expect(SupportProjectQueryBuilder.getProjectQueryOptions().select).toContain("IsActive");
  });

  it("translates the UI region code to the indexed SharePoint Choice value", () => {
    expect(SupportProjectQueryBuilder.buildPageFilter({ pageSize: 20, region: "North" })).toBe(
      "Region eq 'Miền Bắc'",
    );
  });
});
