import { readFileSync } from "fs";
import { resolve } from "path";

const stylesheet = readFileSync(
  resolve(
    process.cwd(),
    "src/features/supportCatalog/styles/MdmNavigation.module.scss",
  ),
  "utf8",
);

describe("MDM navigation responsive contract", () => {
  it("stretches page-level loading cards across every support catalog route", () => {
    expect(stylesheet).toMatch(/\.shell\s*\{[\s\S]*?flex:\s*1 1 auto/);
    expect(stylesheet).toMatch(/\.content\s*\{[\s\S]*?flex:\s*1 1 auto/);
    expect(stylesheet).toContain(
      '.content > :global(section[aria-labelledby]) > :global([role="status"])',
    );
  });

  it("declares mobile, tablet, and desktop checkpoints", () => {
    expect(stylesheet).toContain("@media (max-width: 768px)");
    expect(stylesheet).toContain(
      "@media (min-width: 769px) and (max-width: 1024px)",
    );
    expect(stylesheet).toContain("@media (min-width: 1025px)");
  });

  it("confines horizontal overflow and preserves touch/focus/reduced-motion behavior", () => {
    expect(stylesheet).toMatch(/\.navList[\s\S]*overflow-x:\s*auto/);
    expect(stylesheet).toMatch(/\.navLink[\s\S]*min-height:\s*44px/);
    expect(stylesheet).toContain("&:focus-visible");
    expect(stylesheet).toContain("@media (prefers-reduced-motion: reduce)");
  });

  it("stacks guided creation actions on mobile while keeping the relation readable", () => {
    expect(stylesheet).toContain(".nextStepPrompt");
    expect(stylesheet).toContain(".lockedField");
    expect(stylesheet).toMatch(/\.nextStepActions[\s\S]*flex-direction:\s*column/);
  });
});
