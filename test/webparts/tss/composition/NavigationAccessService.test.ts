import { NavigationAccessService } from "../../../../src/webparts/tss/composition/NavigationAccessService";

const evaluation = (decision: "granted" | "denied", issues: readonly unknown[] = []) => ({
  decision,
  issues,
});

describe("NavigationAccessService", () => {
  it("resolves report and SLA view permissions in one authorization request", async () => {
    const evaluateActions = jest.fn().mockResolvedValue({
      "report.view": evaluation("granted"),
      "sla.definition.view": evaluation("denied"),
    });
    const getActiveTeamsForUser = jest.fn().mockResolvedValue([{ key: "TEAM-NORTH" }]);
    const service = new NavigationAccessService(
      { evaluateActions } as any,
      { getActiveTeamsForUser } as any,
    );

    await expect(service.resolve(" USER@CTIN.VN ")).resolves.toEqual({
      reportView: true,
      slaView: false,
    });
    expect(evaluateActions).toHaveBeenCalledWith(expect.objectContaining({
      userEmail: "user@ctin.vn",
      supportTeamKeys: ["TEAM-NORTH"],
    }), ["report.view", "sla.definition.view"]);
  });

  it("fails closed when a granted evaluation contains issues", async () => {
    const service = new NavigationAccessService(
      { evaluateActions: jest.fn().mockResolvedValue({
        "report.view": evaluation("granted", [{ code: "INVALID_SCOPE" }]),
        "sla.definition.view": evaluation("granted"),
      }) } as any,
      { getActiveTeamsForUser: jest.fn().mockResolvedValue([]) } as any,
    );

    await expect(service.resolve("user@ctin.vn")).resolves.toEqual({
      reportView: false,
      slaView: true,
    });
  });

  it("returns explicit denials without querying repositories for an empty identity", async () => {
    const evaluateActions = jest.fn();
    const getActiveTeamsForUser = jest.fn();
    const service = new NavigationAccessService(
      { evaluateActions } as any,
      { getActiveTeamsForUser } as any,
    );

    await expect(service.resolve(" ")).resolves.toEqual({ reportView: false, slaView: false });
    expect(evaluateActions).not.toHaveBeenCalled();
    expect(getActiveTeamsForUser).not.toHaveBeenCalled();
  });
});
