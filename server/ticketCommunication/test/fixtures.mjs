import { generateKeyPair, exportJWK, createLocalJWKSet, SignJWT } from 'jose';
import { SITE_URL } from '../config.mjs';

export const config = {
  tenantId: '11111111-1111-4111-8111-111111111111', clientId: '22222222-2222-4222-8222-222222222222',
  clientSecret: 'test-secret-not-a-credential', audience: 'api://gateway-tests', scope: 'Communication.Send',
  issuer: 'https://login.microsoftonline.com/11111111-1111-4111-8111-111111111111/v2.0',
  jwksUrl: 'https://login.invalid/keys', tokenUrl: 'https://login.invalid/token',
  siteUrl: SITE_URL, flowUrl: 'https://flow.invalid/private?sig=fixture',
  origins: ['https://app.example.test'], httpTimeoutMs: 100, flowTimeoutMs: 100, requestTimeoutMs: 1000,
};
export const email = 'operator@example.test';
export const command = { contractVersion: '1.0', operation: 'SendOutbound', idempotencyKey: 'op-1', messageKey: 'MSG-1',
  threadKey: 'THREAD-1', audience: 'Customer', correlationId: 'op-1' };
const keys = await generateKeyPair('RS256');
const otherKeys = await generateKeyPair('RS256');
const publicJwk = await exportJWK(keys.publicKey);
export const jwks = createLocalJWKSet({ keys: [{ ...publicJwk, kid: 'test', alg: 'RS256', use: 'sig' }] });
export const now = Math.floor(Date.now() / 1000);
export async function token(overrides = {}, useWrongKey = false) {
  const claims = { iss: config.issuer, aud: config.audience, tid: config.tenantId, ver: '2.0',
    oid: '33333333-3333-4333-8333-333333333333', scp: config.scope, iat: now, nbf: now - 5, exp: now + 600, ...overrides };
  return new SignJWT(claims).setProtectedHeader({ alg: 'RS256', kid: 'test' }).sign(useWrongKey ? otherKeys.privateKey : keys.privateKey);
}
export function records() {
  const codes = ['ticket.read', 'ticket.communication.view', 'ticket.communication.customer.send', 'ticket.communication.vendor.send', 'ticket.communication.retry'];
  return {
    TSS_TicketCommunicationMessages: [{ Id: 10, MessageKey: 'MSG-1', IdempotencyKey: 'op-1', CorrelationId: 'op-1',
      Direction: 'Outbound', ThreadId: { Id: 3, ThreadKey: 'THREAD-1' }, TicketId: { Id: 5 } }],
    TSS_TicketCommunicationThreads: [{ Id: 3, ThreadKey: 'THREAD-1', Audience: 'Customer', TicketId: { Id: 5 }, MailboxProfileId: null }],
    TSS_Tickets: [{ Id: 5, CustomerId: { Id: 8, CustomerCode: 'CUST-8' }, ProjectId: { Id: 9, ProjectCode: 'PRJ-9' },
      PrimaryAssignee: { EMail: email }, Author: { EMail: 'creator@example.test' }, AssignedTeamId: { Id: 7, TeamCode: 'TEAM-A' } }],
    TSS_TicketParticipants: [], TSS_Customers: [{ Id: 8, Region: ' Miền Bắc ' }],
    TSS_PermissionSets: [{ Id: 1, PermissionSetCode: 'COMM', Title: 'Communication' }],
    TSS_PermissionAssignments: [{ Id: 1, PrincipalKey: email, PrincipalType: 'User', IsActive: true,
      PermissionSetId: { Id: 1, PermissionSetCode: 'COMM' }, DataScopeJson: JSON.stringify({ scopeType: 'All' }) }],
    TSS_PermissionSetActions: codes.map((ActionCode, n) => ({ Id: n + 1, PermissionSetId: { Id: 1 }, PermissionActionId: { Id: n + 1, ActionCode } })),
    TSS_TeamMembers: [],
  };
}
export function fakeNetwork(data = records(), flowResponse) {
  const calls = [];
  const json = value => new Response(JSON.stringify(value), { status: 200, headers: { 'Content-Type': 'application/json' } });
  const fetchImpl = async (address, options = {}) => {
    const url = new URL(address);
    calls.push({ url, options });
    if (url.href === config.tokenUrl) return json({ token_type: 'Bearer', access_token: 'test-sharepoint-token' });
    if (url.href === config.flowUrl) return flowResponse ? flowResponse(url, options) : json({ ...command,
      operation: undefined, threadKey: undefined, audience: undefined, outcome: 'Sent', deliveryStatus: 'Sent' });
    if (url.origin !== new URL(config.siteUrl).origin) throw new Error('Unexpected test network destination.');
    if (url.pathname.endsWith('/currentuser')) return json({ d: { Email: email } });
    const path = decodeURIComponent(url.pathname);
    const list = path.match(/getbytitle\('([^']+)'\)/)?.[1];
    if (!list || !Object.hasOwn(data, list)) throw new Error('Unexpected SharePoint list in test.');
    const id = path.match(/\/items\((\d+)\)/)?.[1];
    const rows = data[list];
    if (id) {
      const item = rows.find(row => row.Id === Number(id));
      return item ? json({ d: item }) : new Response('', { status: 404 });
    }
    return json({ d: { results: rows } });
  };
  return { fetchImpl, calls, flowCalls: () => calls.filter(call => call.url.href === config.flowUrl) };
}
