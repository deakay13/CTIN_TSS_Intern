import * as fs from "fs";
import * as path from "path";

describe("Intake email exclusion responsive layout", () => {
  it("defines mobile, tablet, and desktop checkpoints for the management panel", () => {
    const source = fs.readFileSync(
      path.resolve(
        process.cwd(),
        "src/features/intakeEmailExclusions/ui/components/IntakeEmailExclusionManagementPanel.module.scss",
      ),
      "utf8",
    );

    expect(source).toContain("@media (max-width: 768px)");
    expect(source).toContain("@media (min-width: 769px) and (max-width: 1024px)");
    expect(source).toContain("@media (min-width: 1025px)");
    expect(source).toContain("min-height: 44px");
    expect(source).toContain("box-sizing: border-box");
    expect(source).toContain("flex: 0 0 auto");
    expect(source).toContain("height: 36px");
    expect(source).toContain("justify-content: flex-end");
  });

  it("defines responsive form spacing checkpoints", () => {
    const source = fs.readFileSync(
      path.resolve(
        process.cwd(),
        "src/features/intakeEmailExclusions/ui/components/IntakeEmailExclusionFormDialog.module.scss",
      ),
      "utf8",
    );

    expect(source).toContain("@media (max-width: 768px)");
    expect(source).toContain("@media (min-width: 769px) and (max-width: 1024px)");
    expect(source).toContain("@media (min-width: 1025px)");
  });
});
