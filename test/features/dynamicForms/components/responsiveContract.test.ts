import {
  FRM_COMPACT_CONTAINER_MAX_WIDTH,
  FRM_RESPONSIVE_CHECKPOINTS,
  FRM_RESPONSIVE_QUERIES,
} from "@features/dynamicForms/components/responsiveContract";
import { readFileSync, existsSync } from "fs";
import { join } from "path";

describe("FRM responsive contract", () => {
  it("defines the approved mobile, tablet, and desktop boundaries", () => {
    expect(FRM_RESPONSIVE_QUERIES).toEqual({
      mobile: "(max-width: 768px)",
      tablet: "(min-width: 769px) and (max-width: 1024px)",
      desktop: "(min-width: 1025px)",
    });
  });

  it("includes the required verification widths", () => {
    expect(FRM_RESPONSIVE_CHECKPOINTS.mobile).toEqual([320, 768]);
    expect(FRM_RESPONSIVE_CHECKPOINTS.tablet).toEqual([769, 1024]);
    expect(FRM_RESPONSIVE_CHECKPOINTS.desktop).toEqual([1025, 1440]);
    expect(FRM_COMPACT_CONTAINER_MAX_WIDTH).toBe(640);
  });

  it("implements all three ranges and container-aware rules in FRM stylesheets", () => {
    const componentDir = join(process.cwd(), "src/features/dynamicForms/components");
    const paths = [
      join(componentDir, "DynamicForms.module.scss"),
      join(componentDir, "FrmManagementLayout/FrmManagementLayout.module.scss"),
      join(componentDir, "FormTemplateDesigner/FormTemplateDesigner.module.scss"),
      join(componentDir, "EmailTemplateEditor/EmailTemplateEditor.module.scss"),
      join(componentDir, "FormTemplateCatalog/FormTemplateCatalog.module.scss"),
      join(componentDir, "TemplatePreview/TemplatePreview.module.scss"),
      join(componentDir, "PublishConfirmationDialog/PublishConfirmationDialog.module.scss"),
    ];

    const stylesheet = paths
      .filter((p) => existsSync(p))
      .map((p) => readFileSync(p, "utf8"))
      .join("\n");

    expect(stylesheet).toContain("@media (max-width: 768px)");
    expect(stylesheet).toContain(
      "@media (min-width: 769px) and (max-width: 1024px)",
    );
    expect(stylesheet).toContain("@media (min-width: 1025px)");
    expect(stylesheet).toContain(".compactShell");
    expect(stylesheet).toContain(":global([class*=\"compactShell\"])");
    expect(stylesheet).toMatch(/\.mobileNavigation\s*\{[\s\S]*?display:\s*grid;/);
    expect(stylesheet).toMatch(/\.table\s*\{[\s\S]*?table-layout:\s*fixed;/);
    expect(stylesheet).toContain("grid-template-columns: minmax(0, 1fr)");
    expect(stylesheet).toMatch(/\.actions\s*>\s*button\s*\{[\s\S]*?min-width:\s*0;/);
    expect(stylesheet.match(/min-height:\s*(?:44px|\$frm-touch-target-min);/g)?.length)
      .toBeGreaterThanOrEqual(4);
    expect(stylesheet).toMatch(
      /\.templateRowButton:focus-visible,[\s\S]*?outline:\s*2px solid #005a9e;/,
    );
    expect(stylesheet).toMatch(
      /\.templateRowButton\s*\{[\s\S]*?min-height:\s*44px;[\s\S]*?width:\s*100%;/,
    );
  });
});
