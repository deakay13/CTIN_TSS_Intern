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
  it.each(TICKET_PERMISSION_ACTION_CODE_LIST)("keeps %s independent from every other TKT action", async (grantedAction) => {
    const evaluateActions = jest.fn(async () => Object.fromEntries(
      TICKET_PERMISSION_ACTION_CODE_LIST.map((action) => [action, {
        decision: action === grantedAction ? "granted" : "denied",
        effectiveScope: scope,
        sources: [],
        issues: [],
      }]),
    ));
    const resolver = new TicketRuntimeAccessResolver(
      { evaluateActions } as never,
      { getActiveTeamsForUser: jest.fn(async () => []) },
    );

    const access = await resolver.resolve(`${grantedAction}@example.com`);

    expect(access.canAction(grantedAction)).toBe(true);
    TICKET_PERMISSION_ACTION_CODE_LIST
      .filter((action) => action !== grantedAction)
      .forEach((action) => expect(access.canAction(action)).toBe(false));
  });

  it("fails closed only the action whose evaluation contains a scope issue", async () => {
    const evaluateActions = jest.fn(async () => Object.fromEntries(
      TICKET_PERMISSION_ACTION_CODE_LIST.map((action) => [action, {
        decision: "granted",
        effectiveScope: {
          ...scope,
          issues: action === "ticket.close" ? [{ assignmentId: 1, code: "INVALID_JSON", message: "Invalid" }] : [],
        },
        sources: [],
        issues: action === "ticket.close" ? [{ assignmentId: 1, code: "INVALID_JSON", message: "Invalid" }] : [],
      }]),
    ));
    const resolver = new TicketRuntimeAccessResolver(
      { evaluateActions } as never,
      { getActiveTeamsForUser: jest.fn(async () => []) },
    );

    const access = await resolver.resolve("agent@example.com");

    expect(access.canAction("ticket.read")).toBe(true);
    expect(access.canAction("ticket.close")).toBe(false);
  });

  it("drops revoked permissions after an explicit snapshot refresh", async () => {
    let granted = true;
    const evaluateActions = jest.fn(async () => Object.fromEntries(
      TICKET_PERMISSION_ACTION_CODE_LIST.map((action) => [action, {
        decision: granted && action === "ticket.read" ? "granted" : "denied",
        effectiveScope: scope,
        sources: [],
        issues: [],
      }]),
    ));
    const resolver = new TicketRuntimeAccessResolver(
      { evaluateActions } as never,
      { getActiveTeamsForUser: jest.fn(async () => []) },
    );

    const beforeRevocation = await resolver.resolve("viewer@example.com");
    granted = false;
    const cached = await resolver.resolve("viewer@example.com");
    const afterRefresh = await resolver.refresh("viewer@example.com");

    expect(beforeRevocation.canAction("ticket.read")).toBe(true);
    expect(cached.canAction("ticket.read")).toBe(true);
    expect(afterRefresh.canAction("ticket.read")).toBe(false);
    expect(afterRefresh.snapshot.resolvedAt).toBeGreaterThanOrEqual(beforeRevocation.snapshot.resolvedAt);
    expect(evaluateActions).toHaveBeenCalledTimes(2);
  });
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
