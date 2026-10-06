import { readFileSync } from "fs";
import { resolve } from "path";

const stylesheet = readFileSync(
  resolve(
    process.cwd(),
    "src/features/supportCatalog/styles/CatalogMetricCards.module.scss",
  ),
  "utf8",
);

describe("AssetMetricCards responsive layout", () => {
  it("keeps all six KPI cards on one desktop row", () => {
    expect(stylesheet).toContain("@media (min-width: 1025px)");
    expect(stylesheet).toMatch(
      /@media \(min-width: 1025px\)\s*\{[\s\S]*?grid-template-columns:\s*repeat\(6,\s*minmax\(0,\s*1fr\)\)/,
    );
  });

  it("preserves tablet and mobile checkpoints", () => {
    expect(stylesheet).toContain("@media (max-width: 768px)");
    expect(stylesheet).toMatch(
      /@media \(min-width: 769px\) and \(max-width: 1024px\)\s*\{[\s\S]*?grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/,
    );
    expect(stylesheet).toMatch(
      /@media \(max-width: 768px\)\s*\{[\s\S]*?\.statsGrid3,\s*\.statsGridResponsive\s*\{[\s\S]*?grid-template-columns:\s*1fr/,
    );
  });
});
