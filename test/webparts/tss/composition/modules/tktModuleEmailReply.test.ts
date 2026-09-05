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

  it("composes the Ticket Communication runtime and binds its read API to RMA", () => {
    const source = fs.readFileSync(path.resolve(
      process.cwd(),
      "src/webparts/tss/composition/modules/tktModule.tsx",
    ), "utf8");

    expect(source).toContain("createTicketCommunicationRuntime");
    expect(source).toContain("TicketDetailCommunicationExtension");
    expect(source).toContain("rmaRuntime.communication.setApi(communicationRuntime.readApi)");
  });
});
