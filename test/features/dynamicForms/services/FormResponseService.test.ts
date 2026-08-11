import {
  createFrmTestRuntime,
  type IFrmTestActor,
} from "../fakes/frmTestBuilders";

const manager: IFrmTestActor = {
  isActive: true,
  roles: ["OperationsManager"],
};

describe("FormResponseService", () => {
  it("stores a response pinned to TemplateCode and Version", async () => {
    const { responseService } = createFrmTestRuntime(manager);
    const result = await responseService.validateAndStore({
      ticketId: 17,
      templateCode: "RESOLVE-DEFAULT",
      version: 1,
      answers: { ResolutionDetails: "Replaced failed component." },
    });

    expect(result.findings).toEqual([]);
    expect(result.response).toMatchObject({
      ticketId: 17,
      templateCode: "RESOLVE-DEFAULT",
      version: 1,
    });
    expect(result.response?.responseSummary).toContain("Chi tiết xử lý");
  });

  it("does not persist an invalid required-field response", async () => {
    const { responseService } = createFrmTestRuntime(manager);
    const result = await responseService.validateAndStore({
      ticketId: 17,
      templateCode: "RESOLVE-DEFAULT",
      version: 1,
      answers: {},
    });

    expect(result.findings[0].code).toBe("REQUIRED");
    expect(await responseService.listByTicket(17)).toHaveLength(0);
  });

  it("keeps a historical response pinned after a later version is published", async () => {
    const { fieldService, lifecycleService, responseService } = createFrmTestRuntime(manager);
    const original = await responseService.validateAndStore({
      ticketId: 18,
      templateCode: "RESOLVE-DEFAULT",
      version: 1,
      answers: { ResolutionDetails: "Thay thiết bị" },
    });

    const draft = await lifecycleService.reopenAsDraft("RESOLVE-DEFAULT");
    await fieldService.saveFields(draft.templateCode, draft.version, [{
      fieldCode: "NewResolutionDetails",
      label: "Chi tiết xử lý mới",
      type: "MultipleLines",
      required: true,
      displayOrder: 1,
    }]);
    await lifecycleService.publish(draft.templateCode, draft.version);
    const historical = await responseService.listByTicket(18);

    expect(original.response).toBeDefined();
    expect(historical).toEqual([
      expect.objectContaining({
        templateCode: "RESOLVE-DEFAULT",
        version: 1,
        answers: original.response?.answers,
        responseSummary: original.response?.responseSummary,
      }),
    ]);
    expect(historical[0].templateSnapshot?.fields[0].fieldCode)
      .toBe("ResolutionDetails");
    expect(await responseService.validateStoredResponse(
      18,
      Number(original.response?.id),
      "Resolve",
    )).toMatchObject({ valid: true });
  });

  it("rejects a stale business release submitted by TKT", async () => {
    const { responseService } = createFrmTestRuntime(manager);
    const result = await responseService.validateAndStore({
      ticketId: 17,
      templateCode: "RESOLVE-DEFAULT",
      version: 2,
      answers: { ResolutionDetails: "Stale release" },
    });

    expect(result.findings[0].code).toBe("TEMPLATE_NOT_PUBLISHED");
    expect(await responseService.listByTicket(17)).toHaveLength(0);
  });

  it("does not invent a SharePoint revision label from the business release", async () => {
    const { responseService, formTemplateRepository } = createFrmTestRuntime(manager);
    const template = await formTemplateRepository.get("RESOLVE-DEFAULT", 1);
    expect(template).toBeDefined();
    jest.spyOn(formTemplateRepository, "get").mockResolvedValue({
      ...template!,
      revisionLabel: undefined,
    });

    const result = await responseService.validateAndStore({
      ticketId: 19,
      templateCode: "RESOLVE-DEFAULT",
      version: 1,
      answers: { ResolutionDetails: "Không được lưu với revision giả." },
    });

    expect(result.findings[0].code).toBe("TEMPLATE_REVISION_UNAVAILABLE");
    expect(await responseService.listByTicket(19)).toHaveLength(0);
  });
});
