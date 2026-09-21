import {
  INTAKE_EMAIL_EXCLUSION_EXPAND_FIELDS,
  INTAKE_EMAIL_EXCLUSION_FIELDS,
  INTAKE_EMAIL_EXCLUSION_LIST_TITLE,
  INTAKE_EMAIL_EXCLUSION_SELECT_FIELDS,
} from "@features/intakeEmailExclusions/config/intakeEmailExclusionSharePointSchema";

describe("intake email exclusion SharePoint contract", () => {
  it("uses the existing list and verified internal field names", () => {
    expect(INTAKE_EMAIL_EXCLUSION_LIST_TITLE).toBe("TSS_IntakeEmailExclusions");
    expect(INTAKE_EMAIL_EXCLUSION_FIELDS).toEqual({
      id: "Id",
      value: "Title",
      matchType: "MatchType",
      isActive: "IsActive",
      note: "Note",
      normalizedKey: "NormalizedKey",
      created: "Created",
      author: "Author",
      modified: "Modified",
      editor: "Editor",
    });
  });

  it("selects and expands audit users explicitly", () => {
    expect(INTAKE_EMAIL_EXCLUSION_SELECT_FIELDS).toContain("NormalizedKey");
    expect(INTAKE_EMAIL_EXCLUSION_SELECT_FIELDS).toContain("Author/Title");
    expect(INTAKE_EMAIL_EXCLUSION_SELECT_FIELDS).toContain("Editor/Title");
    expect(INTAKE_EMAIL_EXCLUSION_EXPAND_FIELDS).toEqual(["Author", "Editor"]);
  });
});
