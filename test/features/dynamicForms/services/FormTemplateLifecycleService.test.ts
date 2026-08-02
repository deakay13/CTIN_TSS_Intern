import {
  createFrmTestRuntime,
  type IFrmTestActor,
} from "../fakes/frmTestBuilders";

const manager: IFrmTestActor = {
  isActive: true,
  roles: ["OperationsManager"],
};

const regionalLead: IFrmTestActor = {
  isActive: true,
  roles: ["RegionalLead"],
};

describe("FormTemplateLifecycleService", () => {
  it("blocks a new Form version when SharePoint is single-version", async () => {
    const { lifecycleService } = createFrmTestRuntime(manager, {
      canCreateIndependentFormVersions: false,
      canPersistAudit: false,
      canPublishTemplates: true,
    });

    await expect(lifecycleService.createNextDraft("RESOLVE-DEFAULT"))
      .rejects.toThrow("chỉ hỗ trợ một phiên bản");
  });

  it("evaluates canPublish correctly across permissions, capabilities, and field findings", async () => {
    const { fieldService, lifecycleService } = createFrmTestRuntime(manager);
    const draft = await lifecycleService.get("CLOSE-DEFAULT", 2);
    const fields = await fieldService.getFields("CLOSE-DEFAULT", 2);

    // Valid manager + draft + fields => true
    expect(lifecycleService.canPublish(draft, fields)).toBe(true);

    // Unauthorized lead => false
    const { lifecycleService: leadLifecycle } = createFrmTestRuntime(regionalLead);
    expect(leadLifecycle.canPublish(draft, fields)).toBe(false);

    // Disabled runtime capability => false
    const { lifecycleService: disabledRuntimeLifecycle } = createFrmTestRuntime(manager, {
      canCreateIndependentFormVersions: true,
      canPersistAudit: false,
      canPublishTemplates: false,
    });
    expect(disabledRuntimeLifecycle.canPublish(draft, fields)).toBe(false);

    // Empty fields => true if no blocking field findings
    expect(lifecycleService.canPublish(draft, [])).toBe(true);
  });

  it("allows archive only for a published version with template-management permission", async () => {
    const { lifecycleService } = createFrmTestRuntime(manager);
    const published = await lifecycleService.get("CLOSE-DEFAULT", 1);
    const draft = await lifecycleService.get("CLOSE-DEFAULT", 2);

    expect(lifecycleService.canArchive(published)).toBe(true);
    expect(lifecycleService.canArchive(draft)).toBe(false);

    const { lifecycleService: leadLifecycle } = createFrmTestRuntime(regionalLead);
    expect(leadLifecycle.canArchive(published)).toBe(false);
  });

  it("creates and retrieves a valid version 1 Draft", async () => {
    const { lifecycleService } = createFrmTestRuntime(manager);

    const saved = await lifecycleService.createNewFamily({
      templateCode: " approve-default ",
      name: " Biểu mẫu phê duyệt mặc định ",
      action: "Approve",
      scope: { type: "Default" },
      priority: 100,
    });

    expect(saved).toMatchObject({
      templateCode: "APPROVE-DEFAULT",
      version: 1,
      status: "Draft",
    });
    expect(await lifecycleService.get("APPROVE-DEFAULT", 1)).toEqual(saved);
  });

  it("rejects creating a second family with the same normalized TemplateCode", async () => {
    const { lifecycleService } = createFrmTestRuntime(manager);

    await expect(lifecycleService.createNewFamily({
      templateCode: " close-default ",
      name: "Trùng mã",
      action: "Close",
      scope: { type: "Default" },
      priority: 100,
    })).rejects.toThrow("đã tồn tại");
  });

  it("updates an existing Draft without changing its identity", async () => {
    const { lifecycleService } = createFrmTestRuntime(manager);
    const current = await lifecycleService.get("CLOSE-DEFAULT", 2);

    const saved = await lifecycleService.updateExistingDraft({
      ...current!,
      name: " Bản nháp đã cập nhật ",
    });

    expect(saved).toMatchObject({
      templateCode: "CLOSE-DEFAULT",
      name: "Bản nháp đã cập nhật",
      version: 2,
      status: "Draft",
    });
  });

  it("does not overwrite a stored Published version when the input claims Draft", async () => {
    const { lifecycleService } = createFrmTestRuntime(manager);
    const published = await lifecycleService.get("CLOSE-DEFAULT", 1);

    await expect(lifecycleService.updateExistingDraft({
      ...published!,
      status: "Draft",
    })).rejects.toThrow("Bản nháp");
  });

  it("rejects a Draft when EffectiveTo is not strictly after EffectiveFrom", async () => {
    const { lifecycleService } = createFrmTestRuntime(manager);
    const current = await lifecycleService.get("CLOSE-DEFAULT", 2);

    await expect(lifecycleService.updateExistingDraft({
      ...current!,
      effectiveFrom: "2026-08-02T00:00:00.000Z",
      effectiveTo: "2026-08-01T00:00:00.000Z",
    })).rejects.toThrow("Hiệu lực đến");
  });

  it("reuses the existing Draft instead of creating another version", async () => {
    const { lifecycleService } = createFrmTestRuntime(manager, {
      canCreateIndependentFormVersions: false,
      canPersistAudit: false,
      canPublishTemplates: true,
    });

    await expect(lifecycleService.createNextDraft(" close-default "))
      .resolves.toMatchObject({
        templateCode: "CLOSE-DEFAULT",
        version: 2,
        status: "Draft",
      });
  });

  it("publishes a Draft and archives the previous Published version", async () => {
    const { lifecycleService } = createFrmTestRuntime(manager);

    const published = await lifecycleService.publish("CLOSE-DEFAULT", 2);

    expect(published.status).toBe("Published");
    expect((await lifecycleService.get("CLOSE-DEFAULT", 1))?.status)
      .toBe("Archived");
  });

  it("restores the prior Published version when publishing the next version fails", async () => {
    const { formTemplateRepository, lifecycleService } = createFrmTestRuntime(manager);
    const originalSetStatus = formTemplateRepository.setStatus.bind(formTemplateRepository);
    jest.spyOn(formTemplateRepository, "setStatus").mockImplementation(
      async (templateCode, version, status) => {
        if (templateCode === "CLOSE-DEFAULT" && version === 2 && status === "Published") {
          throw new Error("target write failed");
        }
        return originalSetStatus(templateCode, version, status);
      },
    );

    await expect(lifecycleService.publish("CLOSE-DEFAULT", 2))
      .rejects.toThrow("target write failed");
    expect((await lifecycleService.get("CLOSE-DEFAULT", 1))?.status)
      .toBe("Published");
  });

  it("creates the next Draft version with the previous field set", async () => {
    const { fieldService, lifecycleService } = createFrmTestRuntime(manager);

    const draft = await lifecycleService.createNextDraft("RESOLVE-DEFAULT");
    const fields = await fieldService.getFields(draft.templateCode, draft.version);

    expect(draft).toEqual(expect.objectContaining({
      templateCode: "RESOLVE-DEFAULT",
      version: 2,
      status: "Draft",
    }));
    expect(fields.length).toBeGreaterThan(0);
  });

  it("archives a Published version without removing its definition or fields", async () => {
    const { fieldService, lifecycleService } = createFrmTestRuntime(manager);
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
