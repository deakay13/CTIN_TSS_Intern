import {
  createInitialFormTemplateDraft,
  getTemplateCodeVersionKey,
  normalizeTemplateCode,
  parseTemplateCodeVersionKey,
} from "@features/dynamicForms/services/policies/templateVersionPolicy";

describe("templateVersionPolicy", () => {
  it("owns TemplateCode normalization and TemplateCodeVersionKey generation", () => {
    expect(normalizeTemplateCode(" tmp01 ")).toBe("TMP01");
    expect(getTemplateCodeVersionKey(" tmp01 ", 2)).toBe("TMP01_2");
    expect(parseTemplateCodeVersionKey("TMP_01_2")).toEqual({
      templateCode: "TMP_01",
      version: 2,
    });
  });

  it("creates a normalized unreleased Draft for a new family", () => {
    expect(createInitialFormTemplateDraft({
      templateCode: " tmp01 ",
      name: " Mẫu TMP01 ",
      action: "Close",
      scope: { type: "Default", valueKey: "ignored" },
      priority: 100,
    })).toEqual(expect.objectContaining({
      templateCode: "TMP01",
      name: "Mẫu TMP01",
      scope: { type: "Default", valueKey: undefined },
      version: 0,
      status: "Draft",
    }));
  });

});
