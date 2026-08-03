import {
  FRM_APP_ROUTES,
  ROUTES,
  getNavigableRoutes,
} from "../../../../src/webparts/tss/routing/routes";

describe("TSS application route overlay", () => {
  it("appends all four FRM routes after the existing core routes", () => {
    expect(FRM_APP_ROUTES.map((route) => route.key)).toEqual([
      "frmTemplates",
      "frmTemplateDesigner",
      "frmEmailTemplates",
      "frmTemplatePreview",
    ]);
    expect(ROUTES.slice(-FRM_APP_ROUTES.length)).toEqual(FRM_APP_ROUTES);
  });

  it("exposes only FRM catalog entry route in main navigation", () => {
    const routeKeys = getNavigableRoutes().map((route) => route.key);

    expect(routeKeys).toContain("frmTemplates");
    expect(routeKeys).not.toContain("frmEmailTemplates");
    expect(routeKeys).not.toContain("frmTemplateDesigner");
    expect(routeKeys).not.toContain("frmTemplatePreview");
  });

  it("provides complete core-compatible metadata for every FRM route", () => {
    FRM_APP_ROUTES.forEach((route) => {
      expect(route.icon).toBeTruthy();
      expect(route.description).toBeTruthy();
      expect(route.navigationOrder).toBeGreaterThan(11);
    });
  });
});
