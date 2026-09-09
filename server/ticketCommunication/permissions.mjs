import { createRequire } from 'node:module';
import { GatewayError } from './contract.mjs';
import { loadPermissionData, loadTicketResource } from './permission-data.mjs';
const require = createRequire(import.meta.url);
const { AuthorizationService, AuthorizationPolicy, TICKET_COMMUNICATION_ACTION_CODES: ACTIONS } =
  require('./.policy-build/server/ticketCommunication/policy-entry.js');

export async function authorizeTicket(sp, email, ticketId, command) {
  const [data, snapshots] = await Promise.all([loadPermissionData(sp, email), loadTicketResource(sp, ticketId)]);
  const authorization = new AuthorizationService({}, {
    getPermissionSets: async () => data.permissionSets,
  }, {
    getAllAssignments: async () => data.assignments,
    getAssignmentsByPrincipals: async keys => {
      const normalized = new Set(keys.map(key => key.trim().toLowerCase()));
      const assignments = data.assignments.filter(row => row.isActive && normalized.has(row.principalKey.trim().toLowerCase()));
      // The browser policy logs malformed source JSON. Reject it here before that diagnostic can reach server logs.
      for (const assignment of assignments) {
        try { JSON.parse(assignment.dataScopeJson); }
        catch { throw new GatewayError(403, 'TKT_COMM_PERMISSION_DENIED'); }
      }
      return assignments;
    },
  });
  const reconciling = command.operation === 'ReconcileOutbound';
  const action = command.operation === 'RetryOutbound' || reconciling ? ACTIONS.retry : command.audience === 'Vendor' ? ACTIONS.vendorSend : ACTIONS.customerSend;
  const required = [['ticket.read', snapshots.readResource], [action, snapshots.resource]];
  if (reconciling) required.push([ACTIONS.view, snapshots.resource]);
  const evaluations = await authorization.evaluateActions({ userEmail: email, supportTeamKeys: data.supportTeamKeys,
    m365GroupIds: [], isSiteAdminFallback: false }, required.map(([code]) => code));
  const policy = new AuthorizationPolicy();
  for (const [code, resource] of required) {
    const value = evaluations[code];
    if (!value || value.decision !== 'granted' || value.issues.length || value.effectiveScope.issues.length ||
        !policy.isResourceAllowed(resource, value.effectiveScope, email)) {
      throw new GatewayError(403, 'TKT_COMM_PERMISSION_DENIED');
    }
  }
}
