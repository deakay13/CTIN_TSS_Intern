import { readFileSync } from "fs";
import { join } from "path";

describe("SlaManagementPage responsive UI checkpoints", () => {
  const stylesheet = readFileSync(
    join(
      process.cwd(),
      "src/features/supportSla/styles/SlaManagementPage.module.scss",
    ),
    "utf8",
  );

  it("uses a full-width workspace with the required checkpoints", () => {
    expect(stylesheet).toContain(".workspace");
    expect(stylesheet).toContain("width: 100%");
    expect(stylesheet).toContain("max-width: none");
    expect(stylesheet).not.toContain("max-width: 1180px");
    expect(stylesheet).not.toContain("grid-template-columns: 236px");
    expect(stylesheet).toContain("@media (max-width: 1024px)");
    expect(stylesheet).toContain("@media (max-width: 768px)");
    expect(stylesheet).toContain("@media (max-width: 420px)");
  });

  it("keeps the horizontal tab rail and KPI cards responsive", () => {
    expect(stylesheet).toContain(".categoryTabs");
    expect(stylesheet).toMatch(
      /\.metricStrip\s*\{[\s\S]*?grid-template-columns:\s*repeat\(4,/,
    );
    expect(stylesheet).toMatch(
      /@media \(max-width: 1024px\)[\s\S]*?\.metricStrip,[\s\S]*?repeat\(2,/,
    );
    expect(stylesheet).toMatch(
      /@media \(max-width: 420px\)[\s\S]*?\.metricStrip,[\s\S]*?1fr/,
    );
  });

  it("keeps controls touch-friendly and keyboard focus visible", () => {
    expect(stylesheet).toContain("min-height: 44px");
    expect(stylesheet).toContain(":focus-visible");
    expect(stylesheet).toContain("@media (prefers-reduced-motion: reduce)");
  });
});
