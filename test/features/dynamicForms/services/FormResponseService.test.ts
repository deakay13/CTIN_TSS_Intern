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
    const { lifecycleService, responseService } = createFrmTestRuntime(manager);
    const original = await responseService.validateAndStore({
      ticketId: 18,
      templateCode: "CLOSE-DEFAULT",
      version: 1,
      answers: {
        RootCause: "Thiết bị lỗi",
        Workaround: "Thay thiết bị",
        CustomerConfirmed: true,
      },
    });

    await lifecycleService.publish("CLOSE-DEFAULT", 2);
    const historical = await responseService.listByTicket(18);

    expect(original.response).toBeDefined();
    expect(historical).toEqual([
      expect.objectContaining({
        templateCode: "CLOSE-DEFAULT",
        version: 1,
        answers: original.response?.answers,
        responseSummary: original.response?.responseSummary,
      }),
    ]);
    expect((await lifecycleService.get("CLOSE-DEFAULT", 1))?.status)
      .toBe("Archived");
    expect(await responseService.validateStoredResponse(
      18,
      Number(original.response?.id),
      "Close",
    )).toMatchObject({ valid: true });
  });
});
