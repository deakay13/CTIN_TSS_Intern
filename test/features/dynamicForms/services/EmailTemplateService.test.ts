import {
  createFrmTestRuntime,
  type IFrmTestActor,
} from "../fakes/frmTestBuilders";

const manager: IFrmTestActor = {
  isActive: true,
  roles: ["OperationsManager"],
};

describe("Email Template lifecycle", () => {
  it("creates the next Draft version and archives the previous Published version", async () => {
    const { emailService } = createFrmTestRuntime(manager);

    const draft = await emailService.createNextDraft({
      templateType: "Acknowledgement",
      scope: { type: "Default" },
    });
    expect(draft).toMatchObject({
      templateType: "Acknowledgement",
      version: 2,
      status: "Draft",
      scope: { type: "Default" },
      priority: 100,
    });

    const published = await emailService.publish({
      templateType: "Acknowledgement",
      scope: { type: "Default" },
      version: 2,
    });
    const versions = await emailService.list();
    expect(published.status).toBe("Published");
    expect(versions.find((item) =>
      item.templateType === "Acknowledgement" && item.version === 1)?.status)
      .toBe("Archived");
  });

  it("does not create a second Draft for the same Email Template type", async () => {
    const { emailService } = createFrmTestRuntime(manager);

    await expect(emailService.createNextDraft({
      templateType: "Resolution",
      scope: { type: "Default" },
    }))
      .rejects.toThrow("đã có một phiên bản Bản nháp");
  });

  it("denies publish to a read-only Regional Lead", async () => {
    const regionalLead: IFrmTestActor = {
      isActive: true,
      roles: ["RegionalLead"],
    };
    const { emailService } = createFrmTestRuntime(regionalLead);

    await expect(emailService.publish({
      templateType: "Resolution",
      scope: { type: "Default" },
      version: 1,
    }))
      .rejects.toThrow("Cần quyền 'PublishTemplates' để thực hiện thao tác này.");
  });

  it("rejects an invalid Email scope or priority before persistence", async () => {
    const { emailService } = createFrmTestRuntime(manager);
    const draft = await emailService.createNextDraft({
      templateType: "Acknowledgement",
      scope: { type: "Default" },
    });

    await expect(emailService.saveDraft({
      ...draft,
      scope: { type: "Project" },
      priority: -1,
    })).rejects.toThrow("Độ ưu tiên");

    await expect(emailService.saveDraft({
      ...draft,
      scope: { type: "Project" },
      priority: 10,
    })).rejects.toThrow("cần có giá trị phạm vi");
  });

  it("reports a readable blocking variable error", async () => {
    const { emailService } = createFrmTestRuntime(manager);
    const draft = await emailService.createNextDraft({
      templateType: "Acknowledgement",
      scope: { type: "Default" },
    });

    await expect(emailService.saveDraft({
      ...draft,
      subject: "Yêu cầu {{UnknownVariable}}",
    })).rejects.toThrow("Biến 'UnknownVariable' không được phép sử dụng.");
  });
});
