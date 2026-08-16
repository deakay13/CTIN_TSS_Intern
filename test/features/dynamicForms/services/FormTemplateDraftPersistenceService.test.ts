import FormTemplateDraftPersistenceService from "@features/dynamicForms/services/FormTemplateDraftPersistenceService";

describe("FormTemplateDraftPersistenceService", () => {
  const template = { templateCode: "FRM-QA", version: 2, status: "Draft" } as any;
  const fields = [{ fieldCode: "summary", displayOrder: 1 }] as any;

  it("saves draft metadata before its fields", async () => {
    const lifecycle = { updateExistingDraft: jest.fn().mockResolvedValue(template) } as any;
    const fieldService = { saveFields: jest.fn().mockResolvedValue(fields) } as any;
    const service = new FormTemplateDraftPersistenceService(lifecycle, fieldService);

    await expect(service.save("FRM-QA", template, fields)).resolves.toEqual({ template, fields });
    expect(lifecycle.updateExistingDraft).toHaveBeenCalledWith(template);
    expect(fieldService.saveFields).toHaveBeenCalledWith("FRM-QA", 2, fields);
  });

  it("publishes only after the persisted draft and fields succeed", async () => {
    const published = { ...template, status: "Published" };
    const lifecycle = { updateExistingDraft: jest.fn().mockResolvedValue(template), publish: jest.fn().mockResolvedValue(published) } as any;
    const fieldService = { saveFields: jest.fn().mockResolvedValue(fields) } as any;
    const service = new FormTemplateDraftPersistenceService(lifecycle, fieldService);

    await expect(service.publish("FRM-QA", template, fields)).resolves.toEqual({ template: published, fields });
    expect(lifecycle.publish).toHaveBeenCalledWith("FRM-QA", 2);
  });
});
