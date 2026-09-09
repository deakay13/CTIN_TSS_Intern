import { isValidProjectUpdatedDate, normalizeProjectUpdatedDate } from "../../../../src/features/supportImport/services/ProjectUpdatedDate";

describe("ProjectUpdatedDate", () => {
  it.each([
    ["5/9/2026", "2026-09-05"],
    ["05/09/2026", "2026-09-05"],
    ["2026-09-05", "2026-09-05"],
    ["2026-09-05T10:20:30Z", "2026-09-05"],
    ["", ""],
  ])("normalizes %s", (input, expected) => {
    expect(normalizeProjectUpdatedDate(input)).toBe(expected);
  });

  it.each(["31/02/2026", "2026-13-01", "2026-09-05Tbad", "not-a-date"])("rejects invalid provided date %s", value => {
    expect(isValidProjectUpdatedDate(value)).toBe(false);
  });

  it("accepts a blank legacy date", () => {
    expect(isValidProjectUpdatedDate(" ")).toBe(true);
  });
});
