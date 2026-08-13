import * as fs from "fs";
import * as path from "path";

describe("TKT email reply composition boundary", () => {
  it("joins TKT and INT only inside webpart composition", () => {
    const source = fs.readFileSync(path.resolve(
      process.cwd(),
      "src/webparts/tss/composition/modules/tktModule.tsx",
    ), "utf8");

    expect(source).toContain("TicketIntakeEmailReplyExtension");
    expect(source).toContain("createIntakeEmailReplyRuntime");
    expect(source).toContain("renderExtension");
  });
});
