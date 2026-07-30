import {
  createMockFrmRuntime,
  type IMockFrmActor,
} from "@features/supportMock";

const manager: IMockFrmActor = {
  isActive: true,
  roles: ["OperationsManager"],
};

describe("Email Template lifecycle", () => {
  it("creates the next Draft version and archives the previous Published version", async () => {
    const { emailService } = createMockFrmRuntime(manager);

    const draft = await emailService.createNextDraft("Acknowledgement");
    expect(draft).toMatchObject({
      templateType: "Acknowledgement",
      version: 2,
      status: "Draft",
      scope: { type: "Default" },
      priority: 100,
    });

    const published = await emailService.publish("Acknowledgement", 2);
    const versions = await emailService.list();
    expect(published.status).toBe("Published");
    expect(versions.find((item) =>
      item.templateType === "Acknowledgement" && item.version === 1)?.status)
      .toBe("Archived");
  });

  it("does not create a second Draft for the same Email Template type", async () => {
    const { emailService } = createMockFrmRuntime(manager);

    await expect(emailService.createNextDraft("Resolution"))
      .rejects.toThrow("đã có một phiên bản Bản nháp");
  });

  it("denies publish to a read-only Regional Lead", async () => {
    const regionalLead: IMockFrmActor = {
      isActive: true,
      roles: ["RegionalLead"],
    };
    const { emailService } = createMockFrmRuntime(regionalLead);

    await expect(emailService.publish("Resolution", 1))
      .rejects.toThrow("Cần quyền 'PublishTemplates' để thực hiện thao tác này.");
  });

  it("rejects an invalid Email scope or priority before persistence", async () => {
    const { emailService } = createMockFrmRuntime(manager);
    const draft = await emailService.createNextDraft("Acknowledgement");

    await expect(emailService.saveDraft({
      ...draft,
      scope: { type: "Project" },
      priority: -1,
    })).rejects.toThrow("Độ ưu tiên mẫu email");

    await expect(emailService.saveDraft({
      ...draft,
      scope: { type: "Project" },
      priority: 10,
    })).rejects.toThrow("yêu cầu ScopeValueKey");
  });

  it("reports a readable blocking variable error", async () => {
    const { emailService } = createMockFrmRuntime(manager);
    const draft = await emailService.createNextDraft("Acknowledgement");

    await expect(emailService.saveDraft({
      ...draft,
      subject: "Yêu cầu {{UnknownVariable}}",
    })).rejects.toThrow("Biến 'UnknownVariable' không được phép sử dụng.");
  });
});
