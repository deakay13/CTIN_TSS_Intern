import {
  createFrmTestRuntime,
  type IFrmTestActor,
} from "../fakes/frmTestBuilders";

const engineer: IFrmTestActor = {
  isActive: true,
  roles: ["SupportEngineer"],
};

describe("RuntimeFormService", () => {
  it("resolves a Published template version and returns fields in display order", async () => {
    const { runtimeService } = createFrmTestRuntime(engineer);

    const form = await runtimeService.resolve({ action: "Resolve" });

    expect(form.template).toMatchObject({
      templateCode: "RESOLVE-DEFAULT",
      version: 1,
      status: "Published",
    });
    expect(form.fields.map((field) => field.displayOrder)).toEqual([1]);
  });

  it("denies runtime use when the actor is inactive", async () => {
    const { runtimeService } = createFrmTestRuntime({
      isActive: false,
      roles: ["SupportEngineer"],
    });

    await expect(runtimeService.resolve({ action: "Resolve" }))
      .rejects.toThrow("UseRuntimeForms");
  });

  it("refreshes authorization before resolving a consequential submission", async () => {
    const { runtimeService, authorization } = createFrmTestRuntime(engineer);
    const refresh = jest.fn().mockResolvedValue(undefined);
    (authorization as typeof authorization & { refresh: () => Promise<void> }).refresh = refresh;

    await runtimeService.resolveForSubmission({ action: "Resolve" });

    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
