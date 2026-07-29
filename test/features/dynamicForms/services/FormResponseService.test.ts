import {
  createMockFrmRuntime,
  type IMockFrmActor,
} from "@features/supportMock";

const manager: IMockFrmActor = {
  isActive: true,
  roles: ["OperationsManager"],
};

describe("FormResponseService", () => {
  it("stores a response pinned to TemplateCode and Version", async () => {
    const { responseService } = createMockFrmRuntime(manager);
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
    expect(result.response?.responseSummary).toContain("Resolution details");
  });

  it("does not persist an invalid required-field response", async () => {
    const { responseService } = createMockFrmRuntime(manager);
    const result = await responseService.validateAndStore({
      ticketId: 17,
      templateCode: "RESOLVE-DEFAULT",
      version: 1,
      answers: {},
    });

    expect(result.findings[0].code).toBe("REQUIRED");
    expect(await responseService.listByTicket(17)).toHaveLength(0);
  });
});
