import type { WebPartContext } from "@microsoft/sp-webpart-base";
import SharePointFormTemplateRepository from
  "@features/dynamicForms/repositories/SharePointFormTemplateRepository";
import type { IFormFieldDefinition } from
  "@features/dynamicForms/models/formField";
import type { IFormTemplateVersion } from
  "@features/dynamicForms/models/formTemplate";

jest.mock("@microsoft/sp-http", () => {
  const SPHttpClient = jest.fn();
  (SPHttpClient as unknown as {
    configurations: { v1: object };
  }).configurations = { v1: {} };
  return { SPHttpClient };
});

const DRAFT: IFormTemplateVersion = {
  templateCode: "TMP01",
  name: "Mẫu TMP01",
  action: "Close",
  scope: { type: "Default" },
  priority: 100,
  version: 2,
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
  VersionForm: version,
  TemplateCodeVersionKey: `TMP01_${version}`,
  Action: "Close",
  ScopeType: "Default",
  ScopeValueKey: null,
  Priority: 100,
  Status: status,
  EffectiveFrom: null,
  EffectiveTo: null,
  "@odata.etag": `"${version}"`,
});

const result = (
  items: readonly Record<string, unknown>[],
): {
  items: readonly Record<string, unknown>[];
  nextLink?: string;
} => ({
  items,
});

const createRepository = (): SharePointFormTemplateRepository =>
  new SharePointFormTemplateRepository({} as WebPartContext);

describe("SharePointFormTemplateRepository", () => {
  it("queries exact identity by TemplateCodeVersionKey", async () => {
    const repository = createRepository();
    const getItems = jest.spyOn(repository, "getItems")
      .mockResolvedValue(result([item(2, "Draft")]) as never);

    await expect(repository.get(" tmp01 ", 2)).resolves.toMatchObject({
      templateCode: "TMP01",
      version: 2,
    });
    expect(getItems.mock.calls[0][1]).toMatchObject({
      filter: "TemplateCodeVersionKey eq 'TMP01_2'",
      top: 2,
    });
  });

  it("queries a normalized family for MAX+1 and Draft reuse planning", async () => {
    const repository = createRepository();
    const getAllItems = jest.spyOn(repository, "getAllItems")
      .mockResolvedValue([
        item(1, "Published"),
        item(2, "Draft"),
      ] as never);

    await expect(repository.listByTemplateCode(" tmp01 ")).resolves.toHaveLength(2);
    expect(getAllItems.mock.calls[0][1]).toMatchObject({
      filter: "TemplateCode eq 'TMP01'",
      top: 500,
    });
  });

  it("turns a unique-key race into a reload-required conflict", async () => {
    const repository = createRepository();
    const getItems = jest.spyOn(repository, "getItems")
      .mockResolvedValueOnce(result([]) as never)
      .mockResolvedValueOnce(result([]) as never)
      .mockResolvedValueOnce(result([item(2, "Draft")]) as never);
    jest.spyOn(repository, "addItem")
      .mockRejectedValue(new Error("HTTP 409 duplicate value"));

    await expect(repository.saveDraft(DRAFT))
      .rejects.toThrow("đã được tạo bởi một thao tác khác");
    expect(getItems).toHaveBeenCalledTimes(3);
  });

  it("uses the new template item ID for Form Field lookup payloads", async () => {
    const repository = createRepository();
    jest.spyOn(repository, "getItems")
      .mockResolvedValue(result([item(2, "Draft", 20)]) as never);
    const fieldStore = (repository as unknown as {
      fields: {
        getAllItems: jest.Mock;
        addItem: jest.Mock;
      };
    }).fields;
    fieldStore.getAllItems = jest.fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{
        FieldCode: "RootCause",
        FieldLabel: "Nguyên nhân",
        FieldType: "MultipleLines",
        IsRequired: true,
        DisplayOrder: 1,
        OptionsJson: null,
      }]);
    fieldStore.addItem = jest.fn().mockResolvedValue({ Id: 91 });
    const fields: readonly IFormFieldDefinition[] = [{
      fieldCode: "RootCause",
      label: "Nguyên nhân",
      type: "MultipleLines",
      required: true,
      displayOrder: 1,
    }];

    await repository.saveFields("TMP01", 2, fields);

    expect(fieldStore.addItem).toHaveBeenCalledWith(
      "TSS_FormFields",
      expect.objectContaining({ TemplateIdId: 20 }),
    );
  });

  it("does not hard-delete stored fields when a stale client payload omits one", async () => {
    const repository = createRepository();
    jest.spyOn(repository, "getItems")
      .mockResolvedValue(result([item(2, "Draft", 20)]) as never);
    const fieldStore = (repository as unknown as {
      fields: {
        getAllItems: jest.Mock;
        updateItemWithEtag: jest.Mock;
        deleteItem: jest.Mock;
      };
    }).fields;
    fieldStore.getAllItems = jest.fn()
      .mockResolvedValueOnce([{
        Id: 91,
        FieldCode: "RootCause",
        FieldLabel: "Nguyên nhân",
        FieldType: "MultipleLines",
        IsRequired: true,
        DisplayOrder: 1,
        OptionsJson: null,
      }, {
        Id: 92,
        FieldCode: "Workaround",
        FieldLabel: "Giải pháp",
        FieldType: "MultipleLines",
        IsRequired: false,
        DisplayOrder: 2,
        OptionsJson: null,
      }])
      .mockResolvedValueOnce([]);
    fieldStore.updateItemWithEtag = jest.fn().mockResolvedValue(undefined);
    fieldStore.deleteItem = jest.fn().mockResolvedValue(undefined);

    await repository.saveFields("TMP01", 2, [{
      fieldCode: "RootCause",
      label: "Nguyên nhân",
      type: "MultipleLines",
      required: true,
      displayOrder: 1,
    }]);

    expect(fieldStore.deleteItem).not.toHaveBeenCalled();
  });

  it("reports a partial Form Field save with completed operation count", async () => {
    const repository = createRepository();
    jest.spyOn(repository, "getItems")
      .mockResolvedValue(result([item(2, "Draft", 20)]) as never);
    const fieldStore = (repository as unknown as {
      fields: {
        getAllItems: jest.Mock;
        addItem: jest.Mock;
      };
    }).fields;
    fieldStore.getAllItems = jest.fn().mockResolvedValue([]);
    fieldStore.addItem = jest.fn()
      .mockResolvedValueOnce({ Id: 91 })
      .mockRejectedValueOnce(new Error("network"));

    await expect(repository.saveFields("TMP01", 2, [{
      fieldCode: "RootCause",
      label: "Nguyên nhân",
      type: "MultipleLines",
      required: true,
      displayOrder: 1,
    }, {
      fieldCode: "Workaround",
      label: "Giải pháp",
      type: "MultipleLines",
      required: true,
      displayOrder: 2,
    }])).rejects.toThrow("sau 1 thao tác");
  });

  it("archives the previous Published version before publishing the Draft", async () => {
    const repository = createRepository();
    const target = item(2, "Draft", 20);
    const previous = item(1, "Published", 10);
    jest.spyOn(repository, "getItems")
      .mockResolvedValueOnce(result([target]) as never)
      .mockResolvedValueOnce(result([{ ...target, Status: "Published" }]) as never);
    jest.spyOn(repository, "getAllItems")
      .mockResolvedValue([previous, target] as never);
    const update = jest.spyOn(
      repository as never,
      "updateItemWithEtag" as never,
    ).mockResolvedValue(undefined as never);

    await expect(repository.publish("TMP01", 2)).resolves.toMatchObject({
      version: 2,
      status: "Published",
    });
    expect(update).toHaveBeenNthCalledWith(
      1,
      "TSS_FormTemplates",
      10,
      { Status: "Archived" },
      "\"1\"",
    );
    expect(update).toHaveBeenNthCalledWith(
      2,
      "TSS_FormTemplates",
      20,
      { Status: "Published" },
      "\"2\"",
    );
  });

  it("requires recovery when publish and previous-version compensation both fail", async () => {
    const repository = createRepository();
    const target = item(2, "Draft", 20);
    const previous = item(1, "Published", 10);
    jest.spyOn(repository, "getItems")
      .mockResolvedValue(result([target]) as never);
    jest.spyOn(repository, "getAllItems")
      .mockResolvedValue([previous, target] as never);
    const update = jest.spyOn(
      repository as never,
      "updateItemWithEtag" as never,
    ) as unknown as jest.Mock;
    update
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("target update failed"))
      .mockRejectedValueOnce(new Error("compensation failed"));

    await expect(repository.publish("TMP01", 2))
      .rejects.toThrow("Cần đối soát trạng thái trên SharePoint");
  });
});
