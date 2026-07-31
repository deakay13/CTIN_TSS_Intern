import { MockFrmStore } from "@features/dynamicForms/repositories/mock/MockFrmStore";
import MockEmailTemplateRepository from "@features/dynamicForms/repositories/mock/MockEmailTemplateRepository";
import type { IEmailTemplateVersion } from "@features/dynamicForms";

describe("MockEmailTemplateRepository", () => {
  let store: MockFrmStore;
  let repo: MockEmailTemplateRepository;

  beforeEach(() => {
    store = new MockFrmStore();
    repo = new MockEmailTemplateRepository(store);
  });

  it("lists and gets email templates by full identity", async () => {
    const list = await repo.list();
    expect(list.length).toBeGreaterThan(0);

    const email = await repo.get({
      templateType: "Acknowledgement",
      scope: { type: "Default" },
      version: 1,
    });
    expect(email).toBeDefined();
    expect(email?.status).toBe("Published");

    const nonExistent = await repo.get({
      templateType: "Acknowledgement",
      scope: { type: "Default" },
      version: 99,
    });
    expect(nonExistent).toBeUndefined();
  });

  it("saves a new email draft and updates existing draft", async () => {
    const draftInput: IEmailTemplateVersion = {
      templateType: "Acknowledgement",
      scope: { type: "Default" },
      priority: 100,
      version: 2,
      status: "Draft",
      subject: "Tiêu đề mới {{TicketNumber}}",
      body: "Nội dung {{Summary}}",
    };

    const saved = await repo.saveDraft(draftInput);
    expect(saved.version).toBe(2);

    const updated = await repo.saveDraft({
      ...saved,
      subject: "Tiêu đề cập nhật {{TicketNumber}}",
    });
    expect(updated.subject).toBe("Tiêu đề cập nhật {{TicketNumber}}");
  });

  it("rejects duplicate draft in the same series", async () => {
    // Seed has Resolution Project MOCK-PRJ-01 v1 as Draft
    const duplicateDraft: IEmailTemplateVersion = {
      templateType: "Resolution",
      scope: { type: "Project", valueKey: "MOCK-PRJ-01" },
      priority: 50,
      version: 2,
      status: "Draft",
      subject: "Trùng draft",
      body: "Body",
    };

    await expect(repo.saveDraft(duplicateDraft)).rejects.toThrow(
      "Mẫu email Resolution đã có một phiên bản Bản nháp.",
    );
  });

  it("publishes email draft and archives previous Published version in same series", async () => {
    // First save v2 Draft for Acknowledgement Default
    await repo.saveDraft({
      templateType: "Acknowledgement",
      scope: { type: "Default" },
      priority: 100,
      version: 2,
      status: "Draft",
      subject: "Tiêu đề v2 {{TicketNumber}}",
      body: "Nội dung v2 {{Summary}}",
    });

    const published = await repo.publish({
      templateType: "Acknowledgement",
      scope: { type: "Default" },
      version: 2,
    });
    expect(published.status).toBe("Published");

    const v1 = await repo.get({
      templateType: "Acknowledgement",
      scope: { type: "Default" },
      version: 1,
    });
    expect(v1?.status).toBe("Archived");
  });

  it("ensures publishing in one scope does not affect series in a different scope", async () => {
    // Acknowledgement Default is Published
    // Create and publish a Project-scoped Acknowledgement v1
    await repo.saveDraft({
      templateType: "Acknowledgement",
      scope: { type: "Project", valueKey: "MOCK-PRJ-01" },
      priority: 50,
      version: 1,
      status: "Draft",
      subject: "Project Ack",
      body: "Project Body",
    });

    await repo.publish({
      templateType: "Acknowledgement",
      scope: { type: "Project", valueKey: "MOCK-PRJ-01" },
      version: 1,
    });

    // Acknowledgement Default v1 should still be Published
    const defaultAck = await repo.get({
      templateType: "Acknowledgement",
      scope: { type: "Default" },
      version: 1,
    });
    expect(defaultAck?.status).toBe("Published");
  });

  it("archives email template version", async () => {
    const archived = await repo.archive({
      templateType: "Acknowledgement",
      scope: { type: "Default" },
      version: 1,
    });
    expect(archived.status).toBe("Archived");
  });
});
