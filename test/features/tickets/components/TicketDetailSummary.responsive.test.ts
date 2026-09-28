import * as fs from "fs";
import * as path from "path";

const stylesheetPath = path.resolve(__dirname, "../../../../src/features/tickets/styles/TicketDetailSummary.module.scss");

describe("Ticket detail summary responsive checkpoints", () => {
  const stylesheet = fs.readFileSync(stylesheetPath, "utf8");

  it("defines mobile, tablet, and desktop action row layouts", () => {
    expect(stylesheet).toContain("@media (max-width: 768px)");
    expect(stylesheet).toContain("@media (min-width: 769px) and (max-width: 1024px)");
    expect(stylesheet).toContain("@media (min-width: 1025px)");
    expect(stylesheet).toContain("flex-wrap: wrap");
    expect(stylesheet).toContain("justify-content: space-between");
  });

  it("stacks the back and action controls on mobile", () => {
    expect(stylesheet).toMatch(
      /@media \(max-width: 768px\)[\s\S]*?\.navigationRow\s*\{[^}]*flex-direction: column;/,
    );
    expect(stylesheet).toMatch(
      /@media \(max-width: 768px\)[\s\S]*?\.navigationActions\s*\{[^}]*width: 100%;/,
    );
  });
});
