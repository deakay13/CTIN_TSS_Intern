import * as fs from "fs";
import * as path from "path";

describe("IntakeEmailReplyModal responsive layout", () => {
  it("defines mobile, tablet, and desktop checkpoints", () => {
    const source = fs.readFileSync(path.resolve(
      process.cwd(),
      "src/features/intakeRequest/components/IntakeEmailReplyModal/IntakeEmailReplyModal.module.scss",
    ), "utf8");

    expect(source).toContain("@media (max-width: 768px)");
    expect(source).toContain("@media (min-width: 769px) and (max-width: 1024px)");
    expect(source).toContain("@media (min-width: 1025px)");
  });
});
