import type { IEmailTemplate } from "@features/dynamicForms";
import MockEmailTemplateRepository from "@features/dynamicForms/repositories/mock/MockEmailTemplateRepository";
import { MockFrmStore } from "@features/dynamicForms/repositories/mock/MockFrmStore";

const identity = {
  templateType: "Acknowledgement" as const,
  scope: { type: "Default" as const },
};

describe("MockEmailTemplateRepository", () => {
  it("resolves Email identity by type and scope without a version", async () => {
    const repository = new MockEmailTemplateRepository(new MockFrmStore());
    const template = await repository.get(identity);
    expect(template).toMatchObject(identity);
    expect(template).not.toHaveProperty("version");
  });

  it("saves and publishes a Draft", async () => {
    const repository = new MockEmailTemplateRepository(new MockFrmStore());
    const draft: IEmailTemplate = {
      templateType: "Progress",
      scope: { type: "Project", valueKey: "MOCK-PRJ-01" },
      priority: 20,
      status: "Draft",
      subject: "Cập nhật {{TicketNumber}}",
      body: "{{Summary}}",
    };
    await repository.saveDraft(draft);
    const published = await repository.publish({
      templateType: draft.templateType,
      scope: draft.scope,
    });
    expect(published.status).toBe("Published");
  });

  it("does not overwrite Published or Archived content with a Draft", async () => {
    const repository = new MockEmailTemplateRepository(new MockFrmStore());
    await expect(repository.saveDraft({
      ...(await repository.get(identity))!,
      status: "Draft",
    })).rejects.toThrow("Không thể ghi đè");
  });

  it("archives only Published templates", async () => {
    const repository = new MockEmailTemplateRepository(new MockFrmStore());
    expect((await repository.archive(identity)).status).toBe("Archived");
    await expect(repository.archive({
      templateType: "Resolution",
      scope: { type: "Project", valueKey: "MOCK-PRJ-01" },
    })).rejects.toThrow("đã phát hành");
  });
});
