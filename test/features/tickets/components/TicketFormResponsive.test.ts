import { readFileSync } from "fs";
import { join } from "path";

describe("Ticket create form responsive layout", () => {
  const stylesheet = readFileSync(
    join(process.cwd(), "src/features/tickets/components/TicketForm/TicketForm.module.scss"),
    "utf8",
  );

  it("uses one full-width form surface instead of a constrained card column", () => {
    expect(stylesheet).toMatch(/\.form\s*\{[\s\S]*?width:\s*100%;/);
    expect(stylesheet).not.toMatch(/\.form\s*\{[\s\S]*?max-width:\s*1180px;/);
    expect(stylesheet).toMatch(/\.section\s*\{[\s\S]*?border:\s*0;[\s\S]*?border-bottom:/);
  });

  it.each([375, 768, 769, 1024, 1025, 1440])(
    "keeps a defined layout at the %ipx checkpoint",
    (width) => {
      if (width <= 768) {
        expect(stylesheet).toContain("@media (max-width: 768px)");
        expect(stylesheet).toMatch(/\.grid\s*\{\s*grid-template-columns:\s*1fr;/);
        expect(stylesheet).toMatch(/\.actions\s*\{\s*flex-direction:\s*column;/);
        return;
      }

      if (width <= 1024) {
        expect(stylesheet).toContain("@media (min-width: 769px) and (max-width: 1024px)");
        return;
      }

      expect(stylesheet).toContain("@media (min-width: 1025px)");
      expect(stylesheet).toMatch(/\.form\s*\{[\s\S]*?width:\s*100%;/);
    },
  );
});
