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
    expect(family.length).toBe(2);
    expect(family.every((t) => t.templateCode === "TMP01")).toBe(true);
  });

  it("gets template by templateCode and version", async () => {
    const t1 = await repo.get("TMP01", 1);
    expect(t1).toBeDefined();
    expect(t1?.version).toBe(1);
    expect(t1?.status).toBe("Published");

    const nonExistent = await repo.get("TMP01", 99);
    expect(nonExistent).toBeUndefined();
  });

  it("saves a new draft and updates existing draft in place", async () => {
    const draftInput: IFormTemplateVersion = {
      templateCode: "TMP03",
      name: "Mẫu mới",
      action: "Create",
      scope: { type: "Default" },
      priority: 100,
      version: 1,
      status: "Draft",
    };

    const saved = await repo.saveDraft(draftInput);
    expect(saved.templateCode).toBe("TMP03");
    expect(saved.version).toBe(1);

    const updated = await repo.saveDraft({
      ...saved,
      name: "Mẫu mới cập nhật",
    });
    expect(updated.name).toBe("Mẫu mới cập nhật");
  });

  it("rejects duplicate draft in the same family", async () => {
    // TMP01 already has v2 Draft in seed
    const duplicateDraft: IFormTemplateVersion = {
      templateCode: "TMP01",
      name: "Mẫu trùng draft",
      action: "Create",
      scope: { type: "Default" },
      priority: 100,
      version: 3,
      status: "Draft",
    };

    await expect(repo.saveDraft(duplicateDraft)).rejects.toThrow(
      "Mẫu biểu mẫu 'TMP01' đã có một phiên bản Bản nháp.",
    );
  });

  it("rejects overwriting Published or Archived versions via saveDraft", async () => {
    const publishedOverwrite: IFormTemplateVersion = {
      templateCode: "TMP01",
      name: "Mẫu đè",
      action: "Create",
      scope: { type: "Default" },
      priority: 100,
      version: 1,
      status: "Draft",
    };

    await expect(repo.saveDraft(publishedOverwrite)).rejects.toThrow(
      "Không thể ghi đè phiên bản 'TMP01' v1 đã ở trạng thái Published.",
    );
  });

  it("publishes draft and archives previous Published version in family", async () => {
    // TMP01 v1 is Published, v2 is Draft
    const published = await repo.publish("TMP01", 2);
    expect(published.status).toBe("Published");

    const v1 = await repo.get("TMP01", 1);
    expect(v1?.status).toBe("Archived");
  });

  it("archives template version", async () => {
    const archived = await repo.archive("TMP01", 1);
    expect(archived.status).toBe("Archived");
  });

  it("manages fields for draft version and preserves older version fields", async () => {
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

    // Version 1 fields remain untouched
    const v1FieldsAfter = await repo.getFields("TMP01", 1);
    expect(v1FieldsAfter).toEqual(v1Fields);
  });

  it("rejects saving fields for Published version", async () => {
    await expect(
      repo.saveFields("TMP01", 1, []),
    ).rejects.toThrow(
      "Không thể lưu cấu hình trường cho phiên bản ở trạng thái Published.",
    );
  });
});
