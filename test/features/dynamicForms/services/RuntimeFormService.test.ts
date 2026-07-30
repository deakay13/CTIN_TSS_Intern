import {
  createMockFrmRuntime,
  type IMockFrmActor,
} from "@features/supportMock";

const engineer: IMockFrmActor = {
  isActive: true,
  roles: ["SupportEngineer"],
};

describe("RuntimeFormService", () => {
  it("resolves a Published template version and returns fields in display order", async () => {
    const { runtimeService } = createMockFrmRuntime(engineer);

    const form = await runtimeService.resolve({ action: "Close" });

    expect(form.template).toMatchObject({
      templateCode: "CLOSE-DEFAULT",
      version: 1,
      status: "Published",
    });
    expect(form.fields.map((field) => field.displayOrder)).toEqual([1, 2, 3]);
  });

  it("denies runtime use when the actor is inactive", async () => {
    const { runtimeService } = createMockFrmRuntime({
      isActive: false,
      roles: ["SupportEngineer"],
    });

    await expect(runtimeService.resolve({ action: "Close" }))
      .rejects.toThrow("UseRuntimeForms");
  });
});
