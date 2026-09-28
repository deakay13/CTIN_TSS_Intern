import * as fs from "fs";
import * as path from "path";

const stylesheetPath = path.resolve(__dirname, "../../../../src/features/tickets/styles/DetailPage.module.scss");

describe("Ticket detail page responsive layout", () => {
  const stylesheet = fs.readFileSync(stylesheetPath, "utf8");

  it("keeps the activity history on the right at desktop widths", () => {
    expect(stylesheet).toContain("@media (min-width: 1025px)");
    expect(stylesheet).toContain("grid-template-columns: minmax(0, 1fr) 380px");
    expect(stylesheet).toContain("position: sticky");
  });

  it("stacks details and history on tablet and mobile", () => {
    expect(stylesheet).toContain("@media (max-width: 768px)");
    expect(stylesheet).toContain("@media (min-width: 769px) and (max-width: 1024px)");
    expect(stylesheet).toContain("grid-template-columns: 1fr");
    expect(stylesheet).toContain("grid-template-columns: minmax(0, 1fr) 420px");
  });
});
