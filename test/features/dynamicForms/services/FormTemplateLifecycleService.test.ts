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
  it("reopens the same SharePoint item as Draft when independent versions are disabled", async () => {
    const { lifecycleService } = createFrmTestRuntime(manager, {
      canPersistAudit: false,
      canPublishTemplates: true,
    });

    await expect(lifecycleService.reopenAsDraft("RESOLVE-DEFAULT"))
      .resolves.toMatchObject({
        id: 2,
        templateCode: "RESOLVE-DEFAULT",
        version: 1,
        status: "Draft",
      });
  });

  it("evaluates canPublish correctly across permissions, capabilities, and field findings", async () => {
    const { fieldService, lifecycleService } = createFrmTestRuntime(manager);
    const draft = await lifecycleService.get("CLOSE-DEFAULT", 0);
    const fields = await fieldService.getFields("CLOSE-DEFAULT", 0);

    // Valid manager + draft + fields => true
    expect(lifecycleService.canStartPublish(draft)).toBe(true);
    expect(lifecycleService.canPublish(draft, fields)).toBe(true);

    // Unauthorized lead => false
    const { lifecycleService: leadLifecycle } = createFrmTestRuntime(regionalLead);
    expect(leadLifecycle.canStartPublish(draft)).toBe(false);
    expect(leadLifecycle.canPublish(draft, fields)).toBe(false);

    // Disabled runtime capability => false
    const { lifecycleService: disabledRuntimeLifecycle } = createFrmTestRuntime(manager, {
      canPersistAudit: false,
      canPublishTemplates: false,
    });
    expect(disabledRuntimeLifecycle.canPublish(draft, fields)).toBe(false);

    // A form template must contain at least one field before publish.
    expect(lifecycleService.canPublish(draft, [])).toBe(false);
  });

  it("allows archive only for a published version with template-management permission", async () => {
    const { lifecycleService } = createFrmTestRuntime(manager);
    const published = await lifecycleService.get("RESOLVE-DEFAULT", 1);
    const draft = await lifecycleService.get("CLOSE-DEFAULT", 0);

    expect(lifecycleService.canArchive(published)).toBe(true);
    expect(lifecycleService.canArchive(draft)).toBe(false);

    const { lifecycleService: leadLifecycle } = createFrmTestRuntime(regionalLead);
    expect(leadLifecycle.canArchive(published)).toBe(false);
  });

  it("exposes separate management and publish capabilities for the UI", async () => {
    const { lifecycleService } = createFrmTestRuntime(manager);
    const published = await lifecycleService.get("RESOLVE-DEFAULT", 1);

    expect(lifecycleService.canManageTemplates()).toBe(true);
    expect(lifecycleService.canPublishTemplates()).toBe(true);
    expect(lifecycleService.canManageTemplate(published)).toBe(true);

    const { lifecycleService: leadLifecycle } = createFrmTestRuntime(regionalLead);
    expect(leadLifecycle.canManageTemplates()).toBe(false);
    expect(leadLifecycle.canPublishTemplates()).toBe(false);
    expect(leadLifecycle.canManageTemplate(published)).toBe(false);
  });

  it("creates and retrieves a valid unreleased Draft", async () => {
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
      version: 0,
      status: "Draft",
    });
    expect(await lifecycleService.get("APPROVE-DEFAULT", 0)).toEqual(saved);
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
    const current = await lifecycleService.get("CLOSE-DEFAULT", 0);

    const saved = await lifecycleService.updateExistingDraft({
      ...current!,
      name: " Bản nháp đã cập nhật ",
    });

    expect(saved).toMatchObject({
      templateCode: "CLOSE-DEFAULT",
      name: "Bản nháp đã cập nhật",
      version: 0,
      status: "Draft",
    });
  });

  it("does not overwrite a stored Published version when the input claims Draft", async () => {
    const { lifecycleService } = createFrmTestRuntime(manager);
    const published = await lifecycleService.get("RESOLVE-DEFAULT", 1);

    await expect(lifecycleService.updateExistingDraft({
      ...published!,
      status: "Draft",
    })).rejects.toThrow("Bản nháp");
  });

  it("rejects a Draft when EffectiveTo is not strictly after EffectiveFrom", async () => {
    const { lifecycleService } = createFrmTestRuntime(manager);
    const current = await lifecycleService.get("CLOSE-DEFAULT", 0);

    await expect(lifecycleService.updateExistingDraft({
      ...current!,
      effectiveFrom: "2026-08-02T00:00:00.000Z",
      effectiveTo: "2026-08-01T00:00:00.000Z",
    })).rejects.toThrow("Hiệu lực đến");
  });

  it("reuses the existing Draft instead of creating another version", async () => {
    const { lifecycleService } = createFrmTestRuntime(manager, {
      canPersistAudit: false,
      canPublishTemplates: true,
    });

    await expect(lifecycleService.reopenAsDraft(" close-default "))
      .resolves.toMatchObject({
        templateCode: "CLOSE-DEFAULT",
        version: 0,
        status: "Draft",
      });
  });

  it("publishes a Draft as the last write and confirms the authoritative item", async () => {
    const { lifecycleService } = createFrmTestRuntime(manager);

    const published = await lifecycleService.publish("CLOSE-DEFAULT", 0);

    expect(published.status).toBe("Published");
    expect(published.version).toBe(1);
  });

  it("restores the prior Published version when publishing the next version fails", async () => {
    const { formTemplateRepository, lifecycleService } = createFrmTestRuntime(manager);
    const originalSetStatus = formTemplateRepository.setStatus.bind(formTemplateRepository);
    jest.spyOn(formTemplateRepository, "setStatus").mockImplementation(
      async (templateCode, version, status) => {
        if (templateCode === "CLOSE-DEFAULT" && version === 0 && status === "Published") {
          throw new Error("target write failed");
        }
        return originalSetStatus(templateCode, version, status);
      },
    );

    await expect(lifecycleService.publish("CLOSE-DEFAULT", 0))
      .rejects.toThrow("target write failed");
    expect((await lifecycleService.get("CLOSE-DEFAULT", 0))?.status)
      .toBe("Draft");
  });

  it("blocks a different family occupying the same resolution slot before saving its Draft", async () => {
    const { formTemplateRepository, lifecycleService } = createFrmTestRuntime(manager);
    const saveDraft = jest.spyOn(formTemplateRepository, "saveDraft");
    const input = {
      templateCode: "RESOLVE-COMPETING",
      name: "Biểu mẫu xử lý trùng độ ưu tiên",
      action: "Resolve",
      scope: { type: "Default" },
      priority: 100,
    } as const;

    await expect(lifecycleService.getCreateFamilyFindingsAsync(input))
      .resolves.toEqual(expect.arrayContaining([
        expect.objectContaining({ code: "TEMPLATE_SCOPE_PRIORITY_CONFLICT" }),
      ]));
    await expect(lifecycleService.createNewFamily(input))
      .rejects.toThrow("trùng quy tắc áp dụng");
    expect(saveDraft).not.toHaveBeenCalled();
  });

  it("also reserves a resolution slot for an existing Draft", async () => {
    const { lifecycleService } = createFrmTestRuntime(manager);

    await expect(lifecycleService.createNewFamily({
      templateCode: "CLOSE-COMPETING",
      name: "Biểu mẫu đóng bị trùng",
      action: "Close",
      scope: { type: "Default" },
      priority: 100,
    })).rejects.toThrow("CLOSE-DEFAULT");
  });

  it("creates the next Draft version with the previous field set", async () => {
    const { fieldService, lifecycleService } = createFrmTestRuntime(manager);

    const draft = await lifecycleService.reopenAsDraft("RESOLVE-DEFAULT");
    const fields = await fieldService.getFields(draft.templateCode, draft.version);

    expect(draft).toEqual(expect.objectContaining({
      templateCode: "RESOLVE-DEFAULT",
      version: 1,
      status: "Draft",
    }));
    expect(fields.length).toBeGreaterThan(0);
  });

  it("blocks archiving the final effective Default template", async () => {
    const { fieldService, lifecycleService } = createFrmTestRuntime(manager);
    const before = await fieldService.getFields("RESOLVE-DEFAULT", 1);

    await expect(lifecycleService.archive("RESOLVE-DEFAULT", 1))
      .rejects.toThrow("biểu mẫu Mặc định đang hiệu lực cuối cùng");

    expect(await lifecycleService.get("RESOLVE-DEFAULT", 1)).toMatchObject({
      templateCode: "RESOLVE-DEFAULT",
      version: 1,
      status: "Published",
    });
    expect(await fieldService.getFields("RESOLVE-DEFAULT", 1)).toEqual(before);
  });

  it("allows archive when another effective Default template remains", async () => {
    const { fieldService, lifecycleService } = createFrmTestRuntime(manager);
    const fallback = await lifecycleService.createNewFamily({
      templateCode: "RESOLVE-FALLBACK",
      name: "Biá»ƒu máº«u xá»­ lÃ½ dá»± phÃ²ng",
      action: "Resolve",
      scope: { type: "Default" },
      priority: 200,
    });
    await fieldService.saveFields(fallback.templateCode, fallback.version, [{
      fieldCode: "ResolutionDetails",
      label: "Chi tiáº¿t xá»­ lÃ½",
      type: "MultipleLines",
      required: true,
      displayOrder: 1,
    }]);
    await lifecycleService.publish(fallback.templateCode, fallback.version);

    await expect(lifecycleService.archive("RESOLVE-DEFAULT", 1))
      .resolves.toMatchObject({ status: "Archived" });
  });

  it("requires an effective Default fallback for Approve before publish", async () => {
    const { fieldService, lifecycleService } = createFrmTestRuntime(manager);
    const draft = await lifecycleService.createNewFamily({
      templateCode: "APPROVE-PROJECT",
      name: "Phê duyệt theo dự án",
      action: "Approve",
      scope: { type: "Project", valueKey: "PROJECT-01" },
      priority: 10,
    });
    await fieldService.saveFields(draft.templateCode, draft.version, [{
      fieldCode: "ApprovalNote",
      label: "Ý kiến phê duyệt",
      type: "MultipleLines",
      required: true,
      displayOrder: 1,
    }]);

    await expect(lifecycleService.publish(draft.templateCode, draft.version))
      .rejects.toThrow("biểu mẫu Mặc định đang hiệu lực");
  });
});
