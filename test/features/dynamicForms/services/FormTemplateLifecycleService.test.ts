import {
  createMockFrmRuntime,
  type IMockFrmActor,
} from "@features/supportMock";

const manager: IMockFrmActor = {
  isActive: true,
  roles: ["OperationsManager"],
};

describe("FormTemplateLifecycleService", () => {
  it("publishes a Draft and archives the previous Published version", async () => {
    const { lifecycleService } = createMockFrmRuntime(manager);

    const published = await lifecycleService.publish("CLOSE-DEFAULT", 2);

    expect(published.status).toBe("Published");
    expect((await lifecycleService.get("CLOSE-DEFAULT", 1))?.status)
      .toBe("Archived");
  });

  it("creates the next Draft version with the previous field set", async () => {
    const { fieldService, lifecycleService } = createMockFrmRuntime(manager);
    await lifecycleService.publish("CLOSE-DEFAULT", 2);

    const draft = await lifecycleService.createNextDraft("CLOSE-DEFAULT");
    const fields = await fieldService.getFields(draft.templateCode, draft.version);

    expect(draft).toEqual(expect.objectContaining({
      templateCode: "CLOSE-DEFAULT",
      version: 3,
      status: "Draft",
    }));
    expect(fields.length).toBeGreaterThan(0);
  });
});
