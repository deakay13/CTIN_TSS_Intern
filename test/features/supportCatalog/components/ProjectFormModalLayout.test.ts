import {
  getProjectDateGridColumns,
  getProjectPrimaryGridColumns,
} from "../../../../src/features/supportCatalog/components/ProjectManager/ProjectFormModal";

describe("ProjectFormModal responsive layout", () => {
  it.each([
    ["mobile", true, false, "1fr", "1fr"],
    ["tablet", false, true, "repeat(2, 1fr)", "repeat(2, 1fr)"],
    ["desktop", false, false, "repeat(3, 1fr)", "repeat(2, 1fr)"],
  ])("uses the expected %s grid", (_viewport, isMobile, isTablet, primaryColumns, dateColumns) => {
    expect(getProjectPrimaryGridColumns(isMobile, isTablet)).toBe(primaryColumns);
    expect(getProjectDateGridColumns(isMobile)).toBe(dateColumns);
  });
});
