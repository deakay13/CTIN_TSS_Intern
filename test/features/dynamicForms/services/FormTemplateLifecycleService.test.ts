import {
  createMockFrmRuntime,
  type IMockFrmActor,
} from "@features/supportMock";

const manager: IMockFrmActor = {
  isActive: true,
  roles: ["OperationsManager"],
};

describe("FormTemplateLifecycleService", () => {
  it("creates and retrieves a valid version 1 Draft", async () => {
    const { lifecycleService } = createMockFrmRuntime(manager);

    const saved = await lifecycleService.saveDraft({
      templateCode: "APPROVE-DEFAULT",
      name: "Biểu mẫu phê duyệt mặc định",
      action: "Approve",
      scope: { type: "Default" },
      priority: 100,
      version: 1,
      status: "Draft",
    });

    expect(saved).toMatchObject({
      templateCode: "APPROVE-DEFAULT",
      version: 1,
      status: "Draft",
    });
    expect(await lifecycleService.get("APPROVE-DEFAULT", 1)).toEqual(saved);
  });

  it("rejects an inactive scope key before saving the Draft", async () => {
    const { lifecycleService } = createMockFrmRuntime(manager);

    await expect(lifecycleService.saveDraft({
      templateCode: "CLOSE-UNKNOWN-PROJECT",
      name: "Biểu mẫu dự án không hợp lệ",
      action: "Close",
      scope: { type: "Project", valueKey: "UNKNOWN" },
      priority: 20,
      version: 1,
      status: "Draft",
    })).rejects.toThrow("không hoạt động");
  });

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

  it("archives a Published version without removing its definition or fields", async () => {
    const { fieldService, lifecycleService } = createMockFrmRuntime(manager);
    const before = await fieldService.getFields("RESOLVE-DEFAULT", 1);

    await lifecycleService.archive("RESOLVE-DEFAULT", 1);

    expect(await lifecycleService.get("RESOLVE-DEFAULT", 1)).toMatchObject({
      templateCode: "RESOLVE-DEFAULT",
      version: 1,
      status: "Archived",
    });
    expect(await fieldService.getFields("RESOLVE-DEFAULT", 1)).toEqual(before);
  });
});
