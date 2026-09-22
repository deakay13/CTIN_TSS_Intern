import { RmaAccessService } from "@features/rma/access/RmaAccessService";
import { RmaAuthorizationAdapter } from "../../../../src/webparts/tss/composition/rma/RmaAuthorizationAdapter";

describe("RMA access", () => {
  test("builds a normalized principal context and exposes a fail-closed snapshot", async () => {
    const evaluateActions = jest.fn().mockResolvedValue({
      "rma.read": {
        decision: "granted",
        effectiveScope: { all: true, isSystemAdmin: false, keyedScopes: {}, dynamicScopes: [], issues: [] },
        issues: [], sources: [],
      },
      "rma.create": {
        decision: "denied",
        effectiveScope: { all: false, isSystemAdmin: false, keyedScopes: {}, dynamicScopes: [], issues: [] },
        issues: [], sources: [],
      },
    });
    const teams = { getActiveTeamsForUser: jest.fn().mockResolvedValue([{
      type: "SupportTeam", key: "TEAM-A", displayName: "Team A", status: "active",
    }]) };
    const adapter = new RmaAuthorizationAdapter({ evaluateActions } as any, teams as any);
    const service = new RmaAccessService(adapter);
    const access = await service.resolve(" User@CTIN.VN ");

    expect(evaluateActions.mock.calls[0][0]).toEqual({
      userEmail: "user@ctin.vn", m365GroupIds: [], supportTeamKeys: ["TEAM-A"], isSiteAdminFallback: false,
    });
    expect(access.can("rma.read")).toBe(true);
    expect(access.can("rma.create")).toBe(false);
    expect(access.hasAnyAccess).toBe(true);
  });

  test("denies resource access when a scoped grant does not match", async () => {
    const log = jest.spyOn(console, "log").mockImplementation(() => undefined);
    const evaluateActions = jest.fn().mockResolvedValue({
      "rma.read": {
        decision: "granted",
        effectiveScope: {
          all: false, isSystemAdmin: false, keyedScopes: { Project: ["PRJ-01"] }, dynamicScopes: [], issues: [],
        },
        issues: [], sources: [],
      },
    });
    const adapter = new RmaAuthorizationAdapter(
      { evaluateActions } as any,
      { getActiveTeamsForUser: jest.fn().mockResolvedValue([]) } as any,
    );
    await expect(adapter.evaluate("user@ctin.vn", "rma.read", {
      ticketId: 1, customerId: 2, projectId: 3, projectKey: "PRJ-02",
    })).resolves.toBe(false);

    expect(log).toHaveBeenCalledWith("[RMA_AUTHORIZATION_RESOURCE]", expect.any(String));
    expect(JSON.parse(log.mock.calls[0][1])).toEqual(expect.objectContaining({
      action: "rma.read",
      decision: "granted",
      allowed: false,
      effectiveScope: expect.objectContaining({
        all: false,
        keyedScopes: { Project: ["PRJ-01"] },
      }),
      resource: expect.objectContaining({
        ticketId: 1,
        projectKey: "PRJ-02",
        customerKey: "2",
      }),
    }));
    log.mockRestore();
  });

  test("logs the assignments and effective scope used by the access snapshot", async () => {
    const log = jest.spyOn(console, "log").mockImplementation(() => undefined);
    const evaluateActions = jest.fn().mockResolvedValue({
      "rma.create": {
        decision: "granted",
        effectiveScope: {
          all: true,
          isSystemAdmin: false,
          keyedScopes: {},
          dynamicScopes: [],
          issues: [],
          sources: [{
            assignmentId: 77,
            principalType: "User",
            principalKey: "user@ctin.vn",
            permissionSetCode: "RMA_OPERATOR",
            grantedScopeType: "All",
          }],
        },
        issues: [],
        sources: [],
      },
    });
    const adapter = new RmaAuthorizationAdapter(
      { evaluateActions } as any,
      { getActiveTeamsForUser: jest.fn().mockResolvedValue([]) } as any,
    );

    await adapter.evaluateSnapshot("user@ctin.vn", ["rma.create"]);

    expect(log).toHaveBeenCalledWith("[RMA_AUTHORIZATION_SNAPSHOT]", expect.any(String));
    expect(JSON.parse(log.mock.calls[0][1])).toEqual(expect.objectContaining({
      action: "rma.create",
      allowed: true,
      effectiveScope: expect.objectContaining({
        all: true,
        sources: [expect.objectContaining({ assignmentId: 77, grantedScopeType: "All" })],
      }),
    }));
    log.mockRestore();
  });
});
