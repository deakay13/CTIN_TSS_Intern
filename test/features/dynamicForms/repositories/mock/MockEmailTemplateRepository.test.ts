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

  it("saves a Draft and performs a technical status update", async () => {
    const repository = new MockEmailTemplateRepository(new MockFrmStore());
    const draft: IEmailTemplate = {
      name: "Cập nhật dự án",
      templateType: "Progress",
      scope: { type: "Project", valueKey: "MOCK-PRJ-01" },
      priority: 20,
      status: "Draft",
      subject: "Cập nhật {{TicketNumber}}",
      body: "{{Summary}}",
    };
    await repository.saveDraft(draft);
    const published = await repository.setStatus({
      templateType: draft.templateType,
      scope: draft.scope,
    }, "Published");
    expect(published.status).toBe("Published");
  });

  it("provides the raw stored template for service lifecycle decisions", async () => {
    const repository = new MockEmailTemplateRepository(new MockFrmStore());
    await expect(repository.saveDraft({
      ...(await repository.get(identity))!,
      status: "Draft",
    })).resolves.toMatchObject({ status: "Draft" });
  });

  it("does not own archive lifecycle rules", async () => {
    const repository = new MockEmailTemplateRepository(new MockFrmStore());
    expect((await repository.setStatus(identity, "Archived")).status).toBe("Archived");
    await expect(repository.setStatus({
      templateType: "Resolution",
      scope: { type: "Project", valueKey: "MOCK-PRJ-01" },
    }, "Archived")).resolves.toMatchObject({ status: "Archived" });
  });
});
