import * as fs from "fs";
import * as path from "path";

const stylesheetPath = path.resolve(__dirname, "../../../src/webparts/tss/Tss.module.scss");

describe("Layout page state responsive height", () => {
  const stylesheet = fs.readFileSync(stylesheetPath, "utf8");

  it("fills the stable mobile viewport", () => {
    expect(stylesheet).toContain("min-height: 100svh");
    expect(stylesheet).toContain("min-height: calc(100svh - 56px)");
  });

  it("keeps a viewport-height fallback for tablet and desktop", () => {
    expect(stylesheet).toContain("min-height: 100vh");
  });

  it("stretches only page-level status cards", () => {
    expect(stylesheet).toContain(".mainContent > :global(section[aria-labelledby])");
    expect(stylesheet).toContain('.mainContent > :global([role="status"])');
    expect(stylesheet).toContain(
      '.mainContent > :global(section[aria-labelledby]) > :global([role="status"])'
    );
  });
});
