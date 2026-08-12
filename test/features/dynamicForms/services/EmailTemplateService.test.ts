import {
  createFrmTestRuntime,
  type IFrmTestActor,
} from "../fakes/frmTestBuilders";

const manager: IFrmTestActor = {
  isActive: true,
  roles: ["OperationsManager"],
};

describe("Email Template lifecycle", () => {
  it("evaluates publish permission, capability, and blocking findings", async () => {
    const { emailService } = createFrmTestRuntime(manager);
    const draft = (await emailService.list()).find((item) => item.status === "Draft");
    expect(emailService.canPublish(draft)).toBe(true);

    const { emailService: leadService } = createFrmTestRuntime({
      isActive: true,
      roles: ["RegionalLead"],
    });
    expect(leadService.canPublish(draft)).toBe(false);

    const { emailService: disabledService } = createFrmTestRuntime(manager, {
      canPersistAudit: false,
      canPublishTemplates: false,
    });
    expect(disabledService.canPublish(draft)).toBe(false);
    expect(emailService.canPublish({ ...draft!, subject: "{{UnknownVar}}" }))
      .toBe(false);
  });

  it("publishes a Draft without introducing an Email version", async () => {
    const { emailService } = createFrmTestRuntime(manager);
    const published = await emailService.publish({
      templateType: "Resolution",
      scope: { type: "Default" },
    });
    expect(published).toMatchObject({
      templateType: "Resolution",
      status: "Published",
    });
    expect(published).not.toHaveProperty("version");
  });

  it("offers Archive only for Published templates and archives them", async () => {
    const { emailService } = createFrmTestRuntime(manager);
    const published = (await emailService.list()).find((item) =>
      item.templateType === "Acknowledgement");
    const draft = (await emailService.list()).find((item) =>
      item.templateType === "Resolution");

    expect(emailService.canArchive(published)).toBe(true);
    expect(emailService.canArchive(draft)).toBe(false);

    const archived = await emailService.archive({
      templateType: "Acknowledgement",
      scope: { type: "Default" },
    });
    expect(archived.status).toBe("Archived");
  });

  it("keeps the current Published template active until its edit Draft is published", async () => {
    const { emailService } = createFrmTestRuntime(manager);
    const current = (await emailService.list()).find((item) =>
      item.templateType === "Acknowledgement")!;

    const localDraft = await emailService.createEditDraft(current);
    expect(localDraft).toMatchObject({
      id: undefined,
      status: "Draft",
      templateType: current.templateType,
      scope: current.scope,
    });
    const savedDraft = await emailService.saveDraft({
      ...localDraft,
      subject: "Nội dung chỉnh sửa {{TicketNumber}}",
    });
    let stored = await emailService.list();
    expect(stored.find((item) => item.id === current.id)?.status).toBe("Published");
    expect(stored.find((item) => item.id === savedDraft.id)?.status).toBe("Draft");

    const replacement = await emailService.publish(savedDraft);
    stored = await emailService.list();
    expect(replacement.status).toBe("Published");
    expect(stored.find((item) => item.id === current.id)?.status).toBe("Archived");
    expect(stored.find((item) => item.id === savedDraft.id)?.status).toBe("Published");
  });

  it("does not overwrite Published or Archived Email Templates with a Draft", async () => {
    const { emailService } = createFrmTestRuntime(manager);
    const published = (await emailService.list()).find((item) =>
      item.templateType === "Acknowledgement")!;

    await expect(emailService.saveDraft({
      ...published,
      status: "Draft",
    })).rejects.toThrow("Không thể ghi đè");
  });

  it("denies publish to a read-only Regional Lead", async () => {
    const { emailService } = createFrmTestRuntime({
      isActive: true,
      roles: ["RegionalLead"],
    });
    await expect(emailService.publish({
      templateType: "Resolution",
      scope: { type: "Default" },
    })).rejects.toThrow("PublishTemplates");
  });

  it("returns field-local scope, priority, Subject, and Body findings", async () => {
    const { emailService } = createFrmTestRuntime(manager);
    const draft = (await emailService.list()).find((item) =>
      item.templateType === "Resolution")!;
    const findings = emailService.getDraftFindings({
      ...draft,
      scope: { type: "Project" },
      priority: -1,
      subject: "",
      body: "",
    });
    expect(findings.map((finding) => finding.fieldCode)).toEqual(
      expect.arrayContaining(["ScopeValueKey", "Priority", "Subject", "Body"]),
    );
  });

  it("rejects a non-default scope key that is absent from the scope catalog", async () => {
    const { emailService } = createFrmTestRuntime(manager);
    const draft = (await emailService.list()).find((item) =>
      item.templateType === "Resolution")!;

    const findings = await emailService.validateDraft({
      ...draft,
      scope: { type: "Project", valueKey: "UNKNOWN-PROJECT" },
    });

    expect(findings).toEqual(expect.arrayContaining([
      expect.objectContaining({
        code: "EMAIL_SCOPE_VALUE_INACTIVE",
        fieldCode: "ScopeValueKey",
        severity: "blocking",
      }),
    ]));

    await expect(emailService.saveDraft({
      ...draft,
      scope: { type: "Project", valueKey: "UNKNOWN-PROJECT" },
    })).rejects.toThrow("Giá trị phạm vi không tồn tại");
  });

  it("associates unsafe or unknown variables with their content field", async () => {
    const { emailService } = createFrmTestRuntime(manager);
    const draft = (await emailService.list()).find((item) =>
      item.templateType === "Resolution")!;
    const findings = emailService.getDraftFindings({
      ...draft,
      subject: "Yêu cầu {{UnknownVariable}}",
      body: "javascript:alert(1)",
    });
    expect(findings).toEqual(expect.arrayContaining([
      expect.objectContaining({ fieldCode: "Subject" }),
      expect.objectContaining({ fieldCode: "Body" }),
    ]));
  });
});
