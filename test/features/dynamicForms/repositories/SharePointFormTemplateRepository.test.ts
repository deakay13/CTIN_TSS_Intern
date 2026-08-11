import type { WebPartContext } from "@microsoft/sp-webpart-base";
import SharePointFormTemplateRepository from "@features/dynamicForms/repositories/SharePointFormTemplateRepository";
import type { IFormFieldDefinition } from "@features/dynamicForms/models/formField";
import type { IFormTemplateVersion } from "@features/dynamicForms/models/formTemplate";

jest.mock("@microsoft/sp-http", () => {
  const SPHttpClient = jest.fn();
  (SPHttpClient as unknown as { configurations: { v1: object } }).configurations = { v1: {} };
  return { SPHttpClient };
});

const DRAFT: IFormTemplateVersion = {
  id: 20,
  templateCode: "TMP01",
  name: "Mẫu TMP01",
  action: "Close",
  scope: { type: "Default" },
  priority: 100,
  version: 2,
  revisionLabel: "2.0",
  status: "Draft",
};

const item = (
  version: number,
  status: IFormTemplateVersion["status"],
  id = version * 10,
): Record<string, unknown> => ({
  Id: id,
  Title: "Mẫu TMP01",
  TemplateCode: "TMP01",
  OData__UIVersionString: `${version}.0`,
  Action: "Close",
  ScopeType: "Default",
  ScopeValueKey: null,
  Priority: 100,
  Status: status,
  EffectiveFrom: null,
  EffectiveTo: null,
  "@odata.etag": `"${version}"`,
});

const result = (items: readonly Record<string, unknown>[]) => ({ items });
const createRepository = (
  context?: WebPartContext,
  publishedVersion: number = 0,
): SharePointFormTemplateRepository => {
  const repository = new SharePointFormTemplateRepository(context || {} as WebPartContext);
  if (!context) {
    jest.spyOn(repository, "listVersions").mockImplementation(async (itemId) => [{
      versionId: 1024,
      revisionLabel: "2.0",
      created: "2026-08-10T02:00:00.000Z",
      isCurrentVersion: true,
      template: {
        ...DRAFT,
        id: itemId,
        version: publishedVersion,
        revisionLabel: "2.0",
      },
    }]);
  }
  return repository;
};

describe("SharePointFormTemplateRepository", () => {
  it("calls items(id)/versions with a bounded projection and maps history", async () => {
    const get = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ value: [{
        VersionLabel: "6.0",
        VersionId: 3072,
        Created: "2026-08-10T02:00:00Z",
        IsCurrentVersion: true,
        CreatedBy: { Title: "Nguyễn Văn A" },
        Title: "Mẫu TMP01",
        TemplateCode: "TMP01",
        Action: "Close",
        ScopeType: "Default",
        ScopeValueKey: null as unknown,
        Priority: 100,
        Status: "Published",
        EffectiveFrom: null as unknown,
        EffectiveTo: null as unknown,
      }] }),
    });
    const repository = createRepository({ spHttpClient: { get } } as unknown as WebPartContext);

    await expect(repository.listVersions(20)).resolves.toEqual([
      expect.objectContaining({
        versionId: 3072,
        revisionLabel: "6.0",
        createdBy: "Nguyễn Văn A",
        isCurrentVersion: true,
        template: expect.objectContaining({ id: 20, version: 1, status: "Published" }),
      }),
    ]);
    expect(get.mock.calls[0][0]).toContain("/items(20)/versions?");
    expect(get.mock.calls[0][0]).not.toContain("/items/20/versions");
    expect(get.mock.calls[0][0]).toContain("$select=VersionLabel,VersionId,Created,IsCurrentVersion");
    expect(get.mock.calls[0][0]).not.toContain("VersionForm");
  });

  it("counts only Published transitions as business releases", async () => {
    const rows = [
      ["6.0", "Published", true],
      ["5.0", "Draft", false],
      ["4.0", "Published", false],
      ["3.0", "Published", false],
      ["2.0", "Draft", false],
      ["1.0", "Draft", false],
    ].map(([label, status, isCurrent], index) => ({
      VersionLabel: label,
      VersionId: (6 - index) * 512,
      Created: `2026-08-${String(10 - index).padStart(2, "0")}T02:00:00Z`,
      IsCurrentVersion: isCurrent,
      Title: "Mẫu TMP01",
      TemplateCode: "TMP01",
      Action: "Close",
      ScopeType: "Default",
      ScopeValueKey: null,
      Priority: 100,
      Status: status,
      EffectiveFrom: null,
      EffectiveTo: null,
    }));
    const get = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ value: rows }),
    });
    const repository = createRepository({ spHttpClient: { get } } as unknown as WebPartContext);

    const history = await repository.listVersions(20);

    expect(history.map((entry) => ({
      revision: entry.revisionLabel,
      release: entry.template.version,
      status: entry.template.status,
    }))).toEqual([
      { revision: "6.0", release: 2, status: "Published" },
      { revision: "5.0", release: 1, status: "Draft" },
      { revision: "4.0", release: 1, status: "Published" },
      { revision: "3.0", release: 1, status: "Published" },
      { revision: "2.0", release: 0, status: "Draft" },
      { revision: "1.0", release: 0, status: "Draft" },
    ]);
  });

  it("reports permission errors and honors an already-aborted signal", async () => {
    const get = jest.fn().mockResolvedValue({ ok: false, status: 403 });
    const repository = createRepository({ spHttpClient: { get } } as unknown as WebPartContext);
    await expect(repository.listVersions(20)).rejects.toThrow("quyền đọc lịch sử");

    const controller = new AbortController();
    controller.abort();
    await expect(repository.listVersions(20, controller.signal)).rejects.toMatchObject({ name: "AbortError" });
  });

  it("rejects malformed history envelopes", async () => {
    const get = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ value: "not-an-array" }),
    });
    const repository = createRepository({ spHttpClient: { get } } as unknown as WebPartContext);
    await expect(repository.listVersions(20)).rejects.toThrow("không hợp lệ");
  });

  it("queries the single item identity by normalized TemplateCode", async () => {
    const repository = createRepository();
    const getItems = jest.spyOn(repository, "getItems")
      .mockResolvedValue(result([item(2, "Draft")]) as never);

    await expect(repository.get(" tmp01 ", 2)).resolves.toMatchObject({
      templateCode: "TMP01",
      version: 0,
    });
    expect(getItems.mock.calls[0][1]).toMatchObject({
      filter: "TemplateCode eq 'TMP01'",
      top: 2,
    });
  });

  it("returns one normalized item per TemplateCode", async () => {
    const repository = createRepository();
    const getItems = jest.spyOn(repository, "getItems")
      .mockResolvedValue(result([item(2, "Draft")]) as never);

    await expect(repository.listByTemplateCode(" tmp01 ")).resolves.toHaveLength(1);
    expect(getItems.mock.calls[0][1]).toMatchObject({
      filter: "TemplateCode eq 'TMP01'",
      top: 2,
    });
  });

  it("rejects duplicate TemplateCode rows as invalid data", async () => {
    const repository = createRepository();
    jest.spyOn(repository, "getItems").mockResolvedValue(
      result([item(2, "Draft", 20), item(3, "Draft", 21)]) as never,
    );
    await expect(repository.get("TMP01", 2)).rejects.toThrow("trùng TemplateCode");
  });

  it("turns a unique-key race into a reload-required conflict", async () => {
    const repository = createRepository();
    const getItems = jest.spyOn(repository, "getItems")
      .mockResolvedValueOnce(result([]) as never)
      .mockResolvedValueOnce(result([item(2, "Draft")]) as never);
    jest.spyOn(repository, "addItem").mockRejectedValue(new Error("HTTP 409 duplicate value"));

    await expect(repository.saveDraft(DRAFT)).rejects.toThrow("đã tồn tại");
    expect(getItems).toHaveBeenCalledTimes(2);
  });

  it("creates a new template at revision 1 without an extra parent update", async () => {
    const repository = createRepository();
    (repository.listVersions as jest.Mock).mockResolvedValue([{
      versionId: 512,
      revisionLabel: "1.0",
      created: "2026-08-10T02:00:00.000Z",
      isCurrentVersion: true,
      template: { ...DRAFT, id: 44, version: 0, revisionLabel: "1.0" },
    }]);
    jest.spyOn(repository, "getItems")
      .mockResolvedValueOnce(result([]) as never)
      .mockResolvedValueOnce(result([item(1, "Draft", 44)]) as never);
    const add = jest.spyOn(repository, "addItem")
      .mockResolvedValue({ Id: 44 } as never);
    const update = jest.spyOn(repository as never, "updateItemWithEtag" as never)
      .mockResolvedValue(undefined as never);

    await expect(repository.saveDraft({
      ...DRAFT,
      id: undefined,
      version: 0,
      revisionLabel: undefined,
    })).resolves.toMatchObject({ version: 0, status: "Draft" });
    expect(add).toHaveBeenCalledTimes(1);
    expect(update).not.toHaveBeenCalled();
  });

  it("does not create a SharePoint revision when an unchanged Draft is saved", async () => {
    const repository = createRepository();
    jest.spyOn(repository, "getItems")
      .mockResolvedValue(result([item(2, "Draft", 20)]) as never);
    const update = jest.spyOn(repository as never, "updateItemWithEtag" as never)
      .mockResolvedValue(undefined as never);

    await expect(repository.saveDraft(DRAFT)).resolves.toMatchObject({
      version: 0,
      status: "Draft",
    });
    expect(update).not.toHaveBeenCalled();
  });

  it("does not create a SharePoint revision when status is already unchanged", async () => {
    const repository = createRepository();
    jest.spyOn(repository, "getItems")
      .mockResolvedValue(result([item(2, "Draft", 20)]) as never);
    const update = jest.spyOn(repository as never, "updateItemWithEtag" as never)
      .mockResolvedValue(undefined as never);

    await expect(repository.setStatus("TMP01", 2, "Draft")).resolves.toMatchObject({
      version: 0,
      status: "Draft",
    });
    expect(update).not.toHaveBeenCalled();
  });

  it("does not update fields or touch the parent when field configuration is unchanged", async () => {
    const repository = createRepository();
    jest.spyOn(repository, "getItems")
      .mockResolvedValue(result([item(2, "Draft", 20)]) as never);
    const parentUpdate = jest.spyOn(repository as never, "updateItemWithEtag" as never)
      .mockResolvedValue(undefined as never);
    const fieldStore = (repository as unknown as {
      fields: { getAllItems: jest.Mock; updateItemWithEtag: jest.Mock };
    }).fields;
    const storedField = {
      Id: 91,
      TemplateIdId: 20,
      FieldCode: "RootCause",
      FieldLabel: "Nguyên nhân",
      FieldType: "Text",
      IsRequired: true,
      DisplayOrder: 1,
      OptionsJson: JSON.stringify({ logicalType: "MultipleLines" }),
      "@odata.etag": '"1"',
    };
    fieldStore.getAllItems = jest.fn()
      .mockResolvedValueOnce([storedField])
      .mockResolvedValueOnce([storedField]);
    fieldStore.updateItemWithEtag = jest.fn().mockResolvedValue(undefined);

    await expect(repository.saveFields("TMP01", 2, [{
      fieldCode: "RootCause",
      label: "Nguyên nhân",
      type: "MultipleLines",
      required: true,
      displayOrder: 1,
    }])).resolves.toHaveLength(1);
    expect(fieldStore.updateItemWithEtag).not.toHaveBeenCalled();
    expect(parentUpdate).not.toHaveBeenCalled();
  });

  it("uses the new template item ID for Form Field lookup payloads", async () => {
    const repository = createRepository();
    jest.spyOn(repository as never, "updateItemWithEtag" as never)
      .mockResolvedValue(undefined as never);
    jest.spyOn(repository, "getItems").mockResolvedValue(result([item(2, "Draft", 20)]) as never);
    const fieldStore = (repository as unknown as {
      fields: { getAllItems: jest.Mock; addItem: jest.Mock };
    }).fields;
    fieldStore.getAllItems = jest.fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{
        FieldCode: "RootCause", FieldLabel: "Nguyên nhân", FieldType: "MultipleLines",
        IsRequired: true, DisplayOrder: 1, OptionsJson: null,
      }]);
    fieldStore.addItem = jest.fn().mockResolvedValue({ Id: 91 });
    const fields: readonly IFormFieldDefinition[] = [{
      fieldCode: "RootCause", label: "Nguyên nhân", type: "MultipleLines", required: true, displayOrder: 1,
    }];

    await repository.saveFields("TMP01", 2, fields);
    expect(fieldStore.addItem).toHaveBeenCalledWith(
      "TSS_FormFields", expect.objectContaining({ TemplateIdId: 20 }),
    );
  });

  it("does not hard-delete stored fields when a stale client payload omits one", async () => {
    const repository = createRepository();
    jest.spyOn(repository as never, "updateItemWithEtag" as never)
      .mockResolvedValue(undefined as never);
    jest.spyOn(repository, "getItems").mockResolvedValue(result([item(2, "Draft", 20)]) as never);
    const fieldStore = (repository as unknown as {
      fields: { getAllItems: jest.Mock; updateItemWithEtag: jest.Mock; deleteItem: jest.Mock };
    }).fields;
    fieldStore.getAllItems = jest.fn()
      .mockResolvedValueOnce([
        { Id: 91, FieldCode: "RootCause", FieldLabel: "Nguyên nhân", FieldType: "MultipleLines", IsRequired: true, DisplayOrder: 1, OptionsJson: null },
        { Id: 92, FieldCode: "Workaround", FieldLabel: "Giải pháp", FieldType: "MultipleLines", IsRequired: false, DisplayOrder: 2, OptionsJson: null },
      ])
      .mockResolvedValueOnce([]);
    fieldStore.updateItemWithEtag = jest.fn().mockResolvedValue(undefined);
    fieldStore.deleteItem = jest.fn().mockResolvedValue(undefined);

    await repository.saveFields("TMP01", 2, [{
      fieldCode: "RootCause", label: "Nguyên nhân", type: "MultipleLines", required: true, displayOrder: 1,
    }]);
    expect(fieldStore.deleteItem).not.toHaveBeenCalled();
  });

  it("reports a partial Form Field save with completed operation count", async () => {
    const repository = createRepository();
    jest.spyOn(repository, "getItems").mockResolvedValue(result([item(2, "Draft", 20)]) as never);
    const fieldStore = (repository as unknown as {
      fields: { getAllItems: jest.Mock; addItem: jest.Mock };
    }).fields;
    fieldStore.getAllItems = jest.fn().mockResolvedValue([]);
    fieldStore.addItem = jest.fn().mockResolvedValueOnce({ Id: 91 }).mockRejectedValueOnce(new Error("network"));

    await expect(repository.saveFields("TMP01", 2, [
      { fieldCode: "RootCause", label: "Nguyên nhân", type: "MultipleLines", required: true, displayOrder: 1 },
      { fieldCode: "Workaround", label: "Giải pháp", type: "MultipleLines", required: true, displayOrder: 2 },
    ])).rejects.toThrow("sau 1 thao tác");
  });

  it("performs one conditional status update without lifecycle orchestration", async () => {
    const repository = createRepository(undefined, 1);
    const target = item(2, "Draft", 20);
    jest.spyOn(repository, "getItems")
      .mockResolvedValueOnce(result([target]) as never)
      .mockResolvedValueOnce(result([{ ...target, Status: "Published" }]) as never);
    const update = jest.spyOn(repository as never, "updateItemWithEtag" as never)
      .mockResolvedValue(undefined as never);

    await expect(repository.setStatus("TMP01", 2, "Published")).resolves.toMatchObject({
      version: 1,
      status: "Published",
    });
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith(
      "TSS_FormTemplates", 20, { Status: "Published" }, "\"2\"",
    );
  });
});
