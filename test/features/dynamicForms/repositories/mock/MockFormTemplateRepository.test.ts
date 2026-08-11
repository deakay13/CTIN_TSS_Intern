import { MockFrmStore } from "@features/dynamicForms/repositories/mock/MockFrmStore";
import MockFormTemplateRepository from "@features/dynamicForms/repositories/mock/MockFormTemplateRepository";
import type { IFormFieldDefinition, IFormTemplateVersion } from "@features/dynamicForms";

describe("MockFormTemplateRepository", () => {
  let store: MockFrmStore;
  let repo: MockFormTemplateRepository;

  beforeEach(() => {
    store = new MockFrmStore();
    repo = new MockFormTemplateRepository(store);
  });

  it("lists all form templates and filters by templateCode", async () => {
    const all = await repo.list();
    expect(all.length).toBeGreaterThan(0);

    const family = await repo.listByTemplateCode("TMP01");
    expect(family.length).toBe(1);
    expect(family.every((t) => t.templateCode === "TMP01")).toBe(true);
  });

  it("gets the current item by templateCode while keeping the compatibility version argument", async () => {
    const t1 = await repo.get("TMP01", 1);
    expect(t1).toBeDefined();
    expect(t1?.version).toBe(1);
    expect(t1?.status).toBe("Published");

    const current = await repo.get("TMP01", 99);
    expect(current).toEqual(t1);
  });

  it("saves a new draft and updates existing draft in place", async () => {
    const draftInput: IFormTemplateVersion = {
      templateCode: "TMP03",
      name: "Mẫu mới",
      action: "Create",
      scope: { type: "Default" },
      priority: 100,
      version: 0,
      status: "Draft",
    };

    const saved = await repo.saveDraft(draftInput);
    expect(saved.templateCode).toBe("TMP03");
    expect(saved.version).toBe(0);

    const updated = await repo.saveDraft({
      ...saved,
      name: "Mẫu mới cập nhật",
    });
    expect(updated.name).toBe("Mẫu mới cập nhật");
  });

  it("does not create a second row for an existing TemplateCode", async () => {
    const duplicateDraft: IFormTemplateVersion = {
      templateCode: "TMP01",
      name: "Mẫu trùng draft",
      action: "Create",
      scope: { type: "Default" },
      priority: 100,
      version: 3,
      status: "Draft",
    };

    await expect(repo.saveDraft(duplicateDraft)).rejects.toThrow("Bản nháp");
  });

  it("keeps Published and Archived items read-only", async () => {
    const publishedOverwrite: IFormTemplateVersion = {
      templateCode: "TMP01",
      name: "Mẫu đè",
      action: "Create",
      scope: { type: "Default" },
      priority: 100,
      version: 1,
      status: "Draft",
    };

    await expect(repo.saveDraft(publishedOverwrite)).rejects.toThrow("Bản nháp");
  });

  it("performs a narrow status update for the requested template version", async () => {
    const published = await repo.setStatus("TMP01", 1, "Published");
    expect(published.status).toBe("Published");
    expect((await repo.get("TMP01", 1))?.status).toBe("Published");

    const archived = await repo.setStatus("TMP01", published.version, "Archived");
    expect(archived.status).toBe("Archived");
  });

  it("manages one authoritative field set for the TemplateCode", async () => {
    const v1Fields = await repo.getFields("TMP01", 1);
    expect(v1Fields.length).toBeGreaterThan(0);

    const newFields: IFormFieldDefinition[] = [
      {
        fieldCode: "NewField",
        label: "Trường mới v2",
        type: "SingleLine",
        required: true,
        displayOrder: 1,
      },
    ];

    const savedFields = await repo.saveFields("TMP01", 2, newFields);
    expect(savedFields.length).toBe(1);
    expect(savedFields[0].fieldCode).toBe("NewField");

    const v1FieldsAfter = await repo.getFields("TMP01", 1);
    expect(v1FieldsAfter).toEqual(newFields);
  });

  it("uses the requested template identity for raw field storage", async () => {
    await expect(repo.saveFields("TMP01", 1, [])).resolves.toEqual([]);
  });
});
