import type { WebPartContext } from "@microsoft/sp-webpart-base";
import SharePointEmailTemplateRepository from
  "@features/dynamicForms/repositories/SharePointEmailTemplateRepository";
import { EMAIL_TEMPLATE_SELECT } from
  "@features/dynamicForms/repositories/frmSharePointSchema";

jest.mock("@microsoft/sp-http", () => {
  const SPHttpClient = jest.fn();
  (SPHttpClient as unknown as { configurations: { v1: object } }).configurations = {
    v1: {},
  };
  return { SPHttpClient };
});

const identity = {
  templateType: "Acknowledgement" as const,
  scope: { type: "Default" as const },
};

const item = (status: "Draft" | "Published" | "Archived") => ({
  Id: 7,
  TemplateEmailName: "Xác nhận tiếp nhận",
  TemplateType: "Ack",
  ScopeType: "Default",
  ScopeValueKey: null as string | null,
  Priority: 100,
  Status: status,
  Subject: "Đã nhận {{TicketNumber}}",
  Body: "{{Summary}}",
  "@odata.etag": '"3"',
});

const result = (items: readonly Record<string, unknown>[]) => ({ items });

describe("SharePointEmailTemplateRepository", () => {
  it("queries identity by TemplateType and Scope without a version field", async () => {
    const repository = new SharePointEmailTemplateRepository({} as WebPartContext);
    const getItems = jest.spyOn(repository, "getItems")
      .mockResolvedValue(result([item("Published")]) as never);

    const template = await repository.get(identity);
    expect(template).toMatchObject({ id: 7, name: "Xác nhận tiếp nhận" });
    expect(template).not.toHaveProperty("version");
    expect(getItems.mock.calls[0][1]).toMatchObject({
      select: expect.arrayContaining(["Id", "TemplateEmailName"]),
      filter: "TemplateType eq 'Ack' and ScopeType eq 'Default' and ScopeValueKey eq null",
      top: 10,
    });
  });

  it("writes TemplateEmailName without Id and reloads the persisted item", async () => {
    const repository = new SharePointEmailTemplateRepository({} as WebPartContext);
    const getById = jest.spyOn(repository, "getItemById")
      .mockResolvedValue(item("Draft") as never);
    const add = jest.fn().mockResolvedValue({ Id: 7 });
    (repository as unknown as { addItem: typeof add }).addItem = add;

    await expect(repository.saveDraft({
      name: "  Xác nhận tiếp nhận  ",
      templateType: "Acknowledgement",
      scope: { type: "Default" },
      priority: 100,
      status: "Draft",
      subject: "Đã nhận {{TicketNumber}}",
      body: "{{Summary}}",
    })).resolves.toMatchObject({ id: 7, name: "Xác nhận tiếp nhận" });

    expect(EMAIL_TEMPLATE_SELECT).toEqual(expect.arrayContaining(["Id", "TemplateEmailName"]));
    expect(add).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
      TemplateEmailName: "Xác nhận tiếp nhận",
    }));
    expect(add.mock.calls[0][1]).not.toHaveProperty("Id");
    expect(getById).toHaveBeenCalledWith(
      expect.any(String),
      7,
      { select: EMAIL_TEMPLATE_SELECT },
      undefined,
    );
  });

  it("updates the requested status through the current ETag boundary", async () => {
    const repository = new SharePointEmailTemplateRepository({} as WebPartContext);
    jest.spyOn(repository, "getItems")
      .mockResolvedValueOnce(result([item("Published")]) as never)
      .mockResolvedValueOnce(result([item("Archived")]) as never);
    const update = jest.fn().mockResolvedValue(undefined);
    (repository as unknown as { updateItemWithEtag: typeof update })
      .updateItemWithEtag = update;

    await expect(repository.setStatus(identity, "Archived")).resolves.toMatchObject({
      status: "Archived",
    });
    expect(update).toHaveBeenCalledWith(
      expect.any(String),
      7,
      { Status: "Archived" },
    );
  });

  it("does not own Email lifecycle transition rules", async () => {
    const repository = new SharePointEmailTemplateRepository({} as WebPartContext);
    jest.spyOn(repository, "getItems")
      .mockResolvedValueOnce(result([item("Draft")]) as never)
      .mockResolvedValueOnce(result([item("Archived")]) as never);
    const update = jest.fn().mockResolvedValue(undefined);
    (repository as unknown as { updateItemWithEtag: typeof update })
      .updateItemWithEtag = update;

    await repository.setStatus(identity, "Archived");
    expect(update).toHaveBeenCalledWith(expect.any(String), 7, {
      Status: "Archived",
    });
  });
});
