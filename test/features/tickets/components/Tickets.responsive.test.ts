import * as fs from "fs";
import * as path from "path";

const stylesheetPath = path.resolve(__dirname, "../../../../src/features/tickets/styles/Tickets.module.scss");

describe("Tickets filter responsive checkpoints", () => {
  const stylesheet = fs.readFileSync(stylesheetPath, "utf8");

  it("stretches the page-level loading card through the ticket wrapper", () => {
    expect(stylesheet).toMatch(/\.ticketsContainer\s*\{[\s\S]*?flex:\s*1 1 auto/);
    expect(stylesheet).toContain(
      '.ticketsContainer > :global(section[aria-labelledby]) > :global([role="status"])',
    );
  });

  it("declares desktop, tablet and mobile layout checkpoints", () => {
    expect(stylesheet).toContain("grid-template-columns: minmax(300px, 1fr) auto;");
    expect(stylesheet).toContain("@media (min-width: 1025px)");
    expect(stylesheet).toContain("@media (min-width: 769px) and (max-width: 1024px)");
    expect(stylesheet).toContain("@media (max-width: 768px)");
  });

  it("stacks the quick filters on mobile while keeping them grouped on wider layouts", () => {
    expect(stylesheet).toMatch(
      /\.quickFilterControls\s*\{[\s\S]*?grid-template-columns: minmax\(160px, 190px\) minmax\(180px, 220px\) auto;/,
    );
    expect(stylesheet).toMatch(
      /@media \(max-width: 768px\)[\s\S]*?\.quickFilterControls\s*\{\s*grid-template-columns: 1fr;/,
    );
  });

  it("keeps the advanced filter action at the same control height as the dropdowns", () => {
    expect(stylesheet).toMatch(
      /\.quickFilterControls \.quickFilterButton\s*\{[\s\S]*?height: 42px !important;[\s\S]*?min-height: 42px !important;[\s\S]*?padding: 12px 16px !important;/,
    );
  });

  it("prevents toolbar overflow on intermediate desktop (1025px - 1279px) and narrow tablet", () => {
    expect(stylesheet).toContain("@media (min-width: 1025px) and (max-width: 1279px)");
    expect(stylesheet).toContain("@media (min-width: 769px) and (max-width: 900px)");
    expect(stylesheet).toMatch(
      /@media \(min-width: 1025px\) and \(max-width: 1279px\)[\s\S]*?\.toolbar\s*\{\s*grid-template-columns: 1fr;/,
    );
  });
});
