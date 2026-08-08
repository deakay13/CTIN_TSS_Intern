import TicketRuntimeAccessResolver from "@features/tickets/adapters/sharepointAdapter/TicketRuntimeAccessResolver";
import {
  TICKET_PERMISSION_ACTION_CODE_LIST,
} from "@features/tickets/contracts/TicketAuthorization";
import type { EffectiveDataScopeExpression } from "@features/supportAccess/domain/models";

const scope: EffectiveDataScopeExpression = {
  isSystemAdmin: false,
  all: true,
  keyedScopes: {},
  dynamicScopes: [],
  sources: [],
  issues: [],
};

describe("TicketRuntimeAccessResolver", () => {
  it("normalizes the principal, evaluates the complete catalog once, and reuses the snapshot", async () => {
    const evaluateActions = jest.fn(async (_context: unknown, _actions: readonly string[]) => Object.fromEntries(
      TICKET_PERMISSION_ACTION_CODE_LIST.map((action) => [action, {
        decision: "granted",
        effectiveScope: scope,
        sources: [],
        issues: [],
      }]),
    ));
    const teamMembershipProvider = {
      getActiveTeamsForUser: jest.fn(async () => [{
        type: "SupportTeam" as const,
        key: "TEAM-OPS",
        displayName: "Operations",
        status: "active" as const,
      }]),
    };
    const resolver = new TicketRuntimeAccessResolver(
      { evaluateActions } as never,
      teamMembershipProvider,
    );

    const first = await resolver.resolve("  MINHNV@CTIN.VN ");
    const second = await resolver.resolve("minhnv@ctin.vn");

    expect(first).toBe(second);
    expect(first.snapshot.principalEmail).toBe("minhnv@ctin.vn");
    expect(Object.isFrozen(first.snapshot)).toBe(true);
    expect(TICKET_PERMISSION_ACTION_CODE_LIST.every((action) => first.snapshot.decisions[action])).toBe(true);
    expect(first.canAction("ticket.create")).toBe(true);
    expect(teamMembershipProvider.getActiveTeamsForUser).toHaveBeenCalledTimes(1);
    expect(evaluateActions).toHaveBeenCalledTimes(1);
    expect(evaluateActions.mock.calls[0][1]).toEqual(TICKET_PERMISSION_ACTION_CODE_LIST);
  });

  it("fails closed when the provider cannot resolve the principal", async () => {
    const resolver = new TicketRuntimeAccessResolver(
      { evaluateActions: jest.fn() } as never,
      { getActiveTeamsForUser: jest.fn(async () => { throw new Error("SharePoint unavailable"); }) },
    );

    await expect(resolver.resolve("user@example.com")).rejects.toThrow("SharePoint unavailable");
  });

  it("denies an action missing from the batch response", async () => {
    const evaluateActions = jest.fn(async (_context: unknown, _actions: readonly string[]) => ({
      "ticket.read": {
        decision: "granted",
        effectiveScope: scope,
        sources: [],
        issues: [],
      },
    }));
    const resolver = new TicketRuntimeAccessResolver(
      { evaluateActions } as never,
      { getActiveTeamsForUser: jest.fn(async () => []) },
    );

    const access = await resolver.resolve("user@example.com");

    expect(access.canAction("ticket.read")).toBe(true);
    expect(access.canAction("ticket.create")).toBe(false);
    await expect(access.assertActionAllowed("ticket.create")).rejects.toThrow("TKT_PERMISSION_DENIED");
  });
});
