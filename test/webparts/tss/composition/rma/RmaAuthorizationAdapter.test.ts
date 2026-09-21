import { RmaAuthorizationAdapter } from "../../../../../src/webparts/tss/composition/rma/RmaAuthorizationAdapter";
import type { IEffectivePermissionEvaluation } from "@features/supportAccess/domain/models";
import type { IRmaAuthorizationResource } from "@features/rma/contracts/IRmaIntegrationPorts";
import { RMA_PERMISSION_ACTION_CODES } from "@features/rma/domain/RmaPermissions";

const grantedRegionCentral = (): IEffectivePermissionEvaluation => ({
  decision: "granted",
  effectiveScope: {
    isSystemAdmin: false,
    all: false,
    keyedScopes: { Region: ["Central"] },
    dynamicScopes: [],
    sources: [],
    issues: [],
  },
  sources: [],
  issues: [],
});

describe("RmaAuthorizationAdapter", () => {
  it("resolves the RBAC decision once and applies it to every resource, matching what per-resource evaluate() would return", async () => {
    const evaluateActions = jest.fn().mockResolvedValue({ [RMA_PERMISSION_ACTION_CODES.read]: grantedRegionCentral() });
    const getActiveTeamsForUser = jest.fn().mockResolvedValue([]);
    const adapter = new RmaAuthorizationAdapter(
      { evaluateActions },
      { getActiveTeamsForUser },
    );

    const resources: readonly IRmaAuthorizationResource[] = [
      { ticketId: 1, customerId: 1, projectId: 1, regionKey: "Miền Trung" },
      { ticketId: 2, customerId: 2, projectId: 2, regionKey: "Miền Nam" },
      { ticketId: 3, customerId: 3, projectId: 3, regionKey: "Toàn quốc" },
    ];

    const results = await adapter.evaluateResources("user@ctin.vn", RMA_PERMISSION_ACTION_CODES.read, resources);

    expect(results).toEqual([true, false, false]);
    // The whole point of evaluateResources: one RBAC round trip for the
    // batch, not one per resource.
    expect(evaluateActions).toHaveBeenCalledTimes(1);
    expect(getActiveTeamsForUser).toHaveBeenCalledTimes(1);

    const individualResults = await Promise.all(
      resources.map((resource) => adapter.evaluate("user@ctin.vn", RMA_PERMISSION_ACTION_CODES.read, resource)),
    );
    expect(individualResults).toEqual(results);
  });

  it("denies every resource when the action is not granted, without a per-resource RBAC call", async () => {
    const evaluateActions = jest.fn().mockResolvedValue({
      [RMA_PERMISSION_ACTION_CODES.read]: { decision: "denied", effectiveScope: {
        isSystemAdmin: false, all: false, keyedScopes: {}, dynamicScopes: [], sources: [], issues: [],
      }, sources: [], issues: [] },
    });
    const getActiveTeamsForUser = jest.fn().mockResolvedValue([]);
    const adapter = new RmaAuthorizationAdapter(
      { evaluateActions },
      { getActiveTeamsForUser },
    );

    const resources: readonly IRmaAuthorizationResource[] = [
      { ticketId: 1, customerId: 1, projectId: 1, regionKey: "Central" },
      { ticketId: 2, customerId: 2, projectId: 2, regionKey: "Central" },
    ];

    const results = await adapter.evaluateResources("user@ctin.vn", RMA_PERMISSION_ACTION_CODES.read, resources);

    expect(results).toEqual([false, false]);
    expect(evaluateActions).toHaveBeenCalledTimes(1);
  });
});
