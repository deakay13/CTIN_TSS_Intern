import { formatImportValue } from "../../../../src/features/supportImport/services/ProjectImportMessages";

describe("formatImportValue", () => {
  it("formats a SharePoint UTC timestamp as its Vietnam calendar date", () => {
    expect(formatImportValue("2021-07-18T17:00:00Z", "date")).toBe("19/07/2021");
  });

  it("preserves a plain SharePoint date without applying a time-zone conversion", () => {
    expect(formatImportValue("2025-07-28", "date")).toBe("28/07/2025");
  });
});
