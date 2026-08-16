import { readFileSync } from "fs";
import { join } from "path";

describe("TKT legacy workflow isolation", () => {
  it("does not expose the mutation service or its command contracts from the production barrel", () => {
    const barrel = readFileSync(
      join(process.cwd(), "src/features/tickets/index.ts"),
      "utf8",
    );

    expect(barrel).not.toContain("default as TicketWorkflowService");
    expect(barrel).not.toMatch(/from "\.\/services\/TicketWorkflowService";[\s\S]*?ICloseTicketCommand/);
    expect(barrel).toContain("TicketCommandService");
  });
});
