import { readFileSync } from "fs";
import { join } from "path";

describe("SlaManagementPage responsive UI checkpoints", () => {
  const stylesheet = readFileSync(
    join(
      process.cwd(),
      "src/features/supportSla/pages/SlaManagementPage.module.scss",
    ),
    "utf8",
  );

  it("defines the required desktop, tablet and mobile layout checkpoints", () => {
    expect(stylesheet).toContain("grid-template-columns: 236px minmax(0, 1fr)");
    expect(stylesheet).toContain("@media (max-width: 1024px)");
    expect(stylesheet).toContain("@media (max-width: 768px)");
    expect(stylesheet).toContain("@media (max-width: 420px)");
  });

  it("keeps controls touch-friendly and keyboard focus visible", () => {
    expect(stylesheet).toContain("min-height: 44px");
    expect(stylesheet).toContain(":focus-visible");
    expect(stylesheet).toContain("@media (prefers-reduced-motion: reduce)");
  });
});
