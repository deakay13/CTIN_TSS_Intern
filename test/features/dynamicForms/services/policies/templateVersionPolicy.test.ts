import type { IFormTemplateVersion } from "@features/dynamicForms";
import {
  calculateNextFormTemplateVersion,
  createInitialFormTemplateDraft,
  getTemplateCodeVersionKey,
  normalizeTemplateCode,
  parseTemplateCodeVersionKey,
  planNextFormTemplateDraft,
} from "@features/dynamicForms/services/policies/templateVersionPolicy";

const template = (
  version: number,
  status: IFormTemplateVersion["status"],
): IFormTemplateVersion => ({
  templateCode: "TMP01",
  name: "Mẫu TMP01",
  action: "Close",
  scope: { type: "Default" },
  priority: 100,
  version,
  status,
});

describe("templateVersionPolicy", () => {
  it("owns TemplateCode normalization and TemplateCodeVersionKey generation", () => {
    expect(normalizeTemplateCode(" tmp01 ")).toBe("TMP01");
    expect(getTemplateCodeVersionKey(" tmp01 ", 2)).toBe("TMP01_2");
    expect(parseTemplateCodeVersionKey("TMP_01_2")).toEqual({
      templateCode: "TMP_01",
      version: 2,
    });
  });

  it("creates a normalized version 1 Draft for a new family", () => {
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
      version: 1,
      status: "Draft",
    }));
  });

  it("uses MAX(version) + 1 and does not depend on item order", () => {
    expect(calculateNextFormTemplateVersion([
      template(3, "Archived"),
      template(1, "Archived"),
      template(2, "Published"),
    ], " tmp01 ")).toBe(4);
  });

  it("reuses the one existing Draft using case-insensitive family identity", () => {
    const plan = planNextFormTemplateDraft([
      template(1, "Published"),
      { ...template(2, "Draft"), templateCode: "tmp01" },
    ], " TMP01 ");

    expect(plan.reused).toBe(true);
    expect(plan.draft).toMatchObject({
      templateCode: "TMP01",
      version: 2,
      status: "Draft",
    });
  });

  it("creates the next Draft from the latest Published or Archived version", () => {
    const plan = planNextFormTemplateDraft([
      template(1, "Archived"),
      template(2, "Published"),
    ], "TMP01");

    expect(plan.reused).toBe(false);
    expect(plan.source?.version).toBe(2);
    expect(plan.draft).toMatchObject({
      templateCode: "TMP01",
      version: 3,
      status: "Draft",
    });
  });

  it("rejects an invalid family with more than one Draft", () => {
    expect(() => planNextFormTemplateDraft([
      template(1, "Draft"),
      template(2, "Draft"),
    ], "TMP01")).toThrow("nhiều hơn một bản nháp");
  });
});
