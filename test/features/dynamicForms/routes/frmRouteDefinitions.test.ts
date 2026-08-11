import { FRM_ROUTE_DEFINITIONS } from "@features/dynamicForms/routes/frmRouteDefinitions";

describe("FRM route definitions", () => {
  it("declares the four routes a future composition root may register", () => {
    expect(FRM_ROUTE_DEFINITIONS.map((route) => route.key)).toEqual([
      "frmTemplates",
      "frmTemplateDesigner",
      "frmEmailTemplates",
      "frmTemplatePreview",
    ]);
  });

  it("marks only the catalog route as navigable in the global sidebar", () => {
    const keys = FRM_ROUTE_DEFINITIONS
      .filter((route) => route.navigable)
      .map((route) => route.key);

    expect(keys).toContain("frmTemplates");
    expect(keys).not.toContain("frmEmailTemplates");
    expect(keys).not.toContain("frmTemplateDesigner");
    expect(keys).not.toContain("frmTemplatePreview");
  });

  it("uses consistent FRM noun phrases while keeping Mẫu email", () => {
    expect(FRM_ROUTE_DEFINITIONS.map((route) => route.label)).toEqual([
      "Biểu mẫu",
      "Trường biểu mẫu",
      "Mẫu email",
      "Bản xem trước",
    ]);
  });
});
