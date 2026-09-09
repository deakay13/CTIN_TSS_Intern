import test from 'node:test';
import assert from 'node:assert/strict';
import { createDispatcher } from '../dispatcher.mjs';
import { isCommand, isResult, result } from '../contract.mjs';
import { SharePointReader } from '../sharepoint.mjs';
import { config, command, email, jwks, now, token, records, fakeNetwork } from './fixtures.mjs';

async function execute(data = records(), input = command, response) {
  const network = fakeNetwork(data, response);
  const dispatch = createDispatcher(config, { ...network, jwks });
  const output = await dispatch(input, `Bearer ${await token()}`);
  return { output, network };
}
test('strict public command/result contracts reject extras, wrong types and mismatched identity', () => {
  assert.equal(isCommand(command), true);
  for (const bad of [{ ...command, receiver: 'x' }, { ...command, senderProfileId: 1 }, { ...command, audience: 'Vendor' },
    { ...command, idempotencyKey: '' }, { ...command, messageKey: 'a'.repeat(161) }, { ...command, contractVersion: 1 },
    { ...command, audience: 'Vendor', senderProfileId: 1.5 }]) assert.equal(isCommand(bad), false);
  assert.equal(isResult(result(command, 'Sent'), command), true);
  assert.equal(isResult({ ...result(command, 'Sent'), correlationId: 'other' }, command), false);
  assert.equal(isResult({ ...result(command, 'Sent'), internal: 'secret' }, command), false);
});
test('invalid signed tokens fail before OBO, SharePoint or flow', async t => {
  const cases = {
    audience: { aud: 'wrong' }, issuer: { iss: 'https://issuer.invalid' }, tenant: { tid: 'wrong' },
    scope: { scp: 'Other' }, expired: { exp: now - 30 }, future: { nbf: now + 600 },
    appOnly: { idtyp: 'app', scp: undefined, roles: [config.scope] }, missingOid: { oid: undefined },
  };
  for (const [name, overrides] of Object.entries(cases)) await t.test(name, async () => {
    const network = fakeNetwork();
    const output = await createDispatcher(config, { ...network, jwks })(command, `Bearer ${await token(overrides)}`);
    assert.equal(output.status, 401);
    assert.equal(network.calls.length, 0);
  });
  for (const credential of [`Bearer ${await token({}, true)}`, 'Bearer e30.e30.', undefined]) {
    const network = fakeNetwork();
    const output = await createDispatcher(config, { ...network, jwks })(command, credential);
    assert.equal(output.status, 401);
    assert.equal(network.calls.length, 0);
  }
});
test('valid request evaluates real RBAC, uses OBO and forwards only the unchanged command', async () => {
  const { output, network } = await execute();
  assert.equal(output.status, 200);
  assert.equal(output.body.outcome, 'Sent');
  assert.equal(network.flowCalls().length, 1);
  const sent = network.flowCalls()[0].options;
  assert.deepEqual(JSON.parse(sent.body), command);
  assert.equal(sent.headers.Authorization, undefined);
  assert.equal(sent.headers.authorization, undefined);
  assert.equal(sent.redirect, 'error');
  const obo = new URLSearchParams(network.calls[0].options.body);
  assert.equal(obo.get('requested_token_use'), 'on_behalf_of');
  assert.equal(obo.get('scope'), 'https://ctinhn.sharepoint.com/.default');
  const spCalls = network.calls.filter(c => c.url.origin === new URL(config.siteUrl).origin);
  assert.ok(spCalls.every(c => c.options.method === 'GET' && c.options.headers.Authorization === 'Bearer test-sharepoint-token'));
});
test('missing, inactive or malformed permission data deny without reaching flow', async () => {
  for (const change of [
    d => { d.TSS_PermissionAssignments = []; },
    d => { d.TSS_PermissionAssignments[0].IsActive = false; },
    d => { d.TSS_PermissionAssignments[0].DataScopeJson = '{bad'; },
    d => { d.TSS_PermissionSetActions = []; },
    d => { d.TSS_PermissionSets = []; },
    d => { d.TSS_PermissionAssignments[0].PrincipalKey = 'other@example.test'; },
  ]) {
    const data = records(); change(data);
    const { output, network } = await execute(data);
    assert.equal(output.status, 403);
    assert.equal(network.flowCalls().length, 0);
  }
});
test('Region, Project, Customer, Team, Assigned and Participating use real policy scope', async () => {
  for (const [scopeType, keys] of [['Region', ['Miền Bắc']], ['Project', ['PRJ-9']], ['Customer', ['CUST-8']], ['Team', ['TEAM-A']], ['Assigned'], ['Participating']]) {
    const data = records();
    data.TSS_TicketParticipants = [{ Id: 1, Role: 'Collaborator', IsActive: true, ParticipantId: { EMail: email } }];
    data.TSS_PermissionAssignments[0].DataScopeJson = JSON.stringify({ scopeType, ...(keys ? { keys } : {}) });
    const { output } = await execute(data);
    assert.equal(output.status, 200, scopeType);
  }
  const data = records();
  data.TSS_PermissionAssignments[0].DataScopeJson = JSON.stringify({ scopeType: 'Region', keys: ['Miền Nam'] });
  const { output, network } = await execute(data);
  assert.equal(output.status, 403); assert.equal(network.flowCalls().length, 0);
});
test('active teams are loaded by Person email and grant current team assignment', async () => {
  const data = records();
  data.TSS_PermissionAssignments[0].PrincipalKey = 'TEAM-A';
  data.TSS_PermissionAssignments[0].PrincipalType = 'SupportTeam';
  data.TSS_TeamMembers = [{ Id: 1, EmployeeId: { EMail: email }, TeamId: { Id: 7, TeamCode: 'TEAM-A', IsActive: true } }];
  assert.equal((await execute(data)).output.status, 200);
  data.TSS_TeamMembers[0].TeamId.IsActive = false;
  assert.equal((await execute(data)).output.status, 403);
});
test('rich-text scope and snapshot normalization preserve authoritative snapshot precedence', async () => {
  const data = records();
  data.TSS_PermissionAssignments[0].DataScopeJson = '<div>{&quot;scopeType&quot;:&quot;Project&quot;,&quot;keys&quot;:[&quot;snapshot-key&quot;]}</div>';
  data.TSS_Tickets[0].ProjectSnapshotJson = '<div>{&quot;id&quot;:9,&quot;code&quot;:&quot;snapshot-key&quot;}</div>';
  assert.equal((await execute(data)).output.status, 200);
  data.TSS_Tickets[0].ProjectSnapshotJson = '{"code":"wrong-key"}';
  assert.equal((await execute(data)).output.status, 403);
});
test('read permission and retry permission are distinct required actions', async () => {
  const data = records();
  data.TSS_PermissionSetActions = data.TSS_PermissionSetActions.filter(r => r.PermissionActionId.ActionCode !== 'ticket.read');
  assert.equal((await execute(data)).output.status, 403);
  const retry = { ...command, operation: 'RetryOutbound' };
  const retryData = records();
  retryData.TSS_PermissionSetActions = retryData.TSS_PermissionSetActions.filter(r => r.PermissionActionId.ActionCode !== 'ticket.communication.retry');
  assert.equal((await execute(retryData, retry)).output.status, 403);
});
test('message/thread identities and duplicate messages reject before flow', async () => {
  for (const change of [
    d => { d.TSS_TicketCommunicationMessages.push({ ...d.TSS_TicketCommunicationMessages[0], Id: 11 }); },
    d => { d.TSS_TicketCommunicationMessages[0].IdempotencyKey = 'other'; },
    d => { d.TSS_TicketCommunicationMessages[0].CorrelationId = 'other'; },
    d => { d.TSS_TicketCommunicationMessages[0].MessageKey = 'MSG-1 '; },
    d => { d.TSS_TicketCommunicationThreads[0].TicketId.Id = 6; },
    d => { d.TSS_TicketCommunicationThreads[0].Audience = 'Vendor'; },
  ]) {
    const data = records(); change(data);
    const { output, network } = await execute(data);
    assert.equal(output.status, 409); assert.equal(network.flowCalls().length, 0);
  }
});

test('ReconcileOutbound requires read, view and retry scope and forwards unchanged keys', async () => {
  const reconcile = { ...command, operation: 'ReconcileOutbound' };
  assert.equal(isCommand(reconcile), true);
  for (const denied of ['ticket.read', 'ticket.communication.view', 'ticket.communication.retry']) {
    const data = records();
    data.TSS_PermissionSetActions = data.TSS_PermissionSetActions.filter(row => row.PermissionActionId.ActionCode !== denied);
    const { output, network } = await execute(data, reconcile);
    assert.equal(output.status, 403, denied);
    assert.equal(network.flowCalls().length, 0);
  }
  const allowed = records();
  allowed.TSS_PermissionSetActions = allowed.TSS_PermissionSetActions.filter(row => !row.PermissionActionId.ActionCode.endsWith('.send'));
  const { output, network } = await execute(allowed, reconcile, () => new Response(JSON.stringify(result(reconcile, 'Accepted', 'TKT_COMM_DELIVERY_UNCERTAIN')), { status: 202 }));
  assert.equal(output.status, 202);
  assert.deepEqual(JSON.parse(network.flowCalls()[0].options.body), reconcile);
  assert.equal(network.flowCalls().length, 1);
  allowed.TSS_PermissionAssignments[0].DataScopeJson = JSON.stringify({ scopeType: 'Region', keys: ['Miền Nam'] });
  const deniedScope = await execute(allowed, reconcile);
  assert.equal(deniedScope.output.status, 403);
  assert.equal(deniedScope.network.flowCalls().length, 0);
});
test('network/timeout/5xx/malformed responses preserve uncertainty and never retry', async () => {
  for (const response of [
    () => { throw new Error('Timeout containing private URL'); },
    () => new Response('bad', { status: 200 }),
    () => new Response('private upstream error', { status: 500 }),
    () => new Response('{}', { status: 504 }),
    () => new Response(JSON.stringify({ ...result(command, 'Sent'), messageKey: 'other' }), { status: 200 }),
    () => new Response('x'.repeat(16385), { status: 200 }),
  ]) {
    const { output, network } = await execute(records(), command, response);
    assert.equal(output.status, 504); assert.equal(output.body.outcome, 'Accepted');
    assert.equal(isResult(output.body, command), true);
    assert.equal(network.flowCalls().length, 1);
    assert.equal(JSON.stringify(output).includes('private'), false);
  }
});
test('401/403/409 upstream responses have safe identity-matched results', async () => {
  for (const status of [401, 403, 409]) {
    const { output } = await execute(records(), command, () => new Response('secret', { status }));
    assert.equal(output.status, status); assert.equal(isResult(output.body, command), true);
    assert.equal(JSON.stringify(output).includes('secret'), false);
  }
});
test('SharePoint paging follows allowed continuations and rejects escaped/repeating destinations', async () => {
  const first = `${config.siteUrl}/_api/web/lists/getbytitle('TSS_PermissionSets')/items?$skiptoken=2`;
  let count = 0;
  const sp = new SharePointReader(config, 'token', { fetchImpl: async () => new Response(JSON.stringify({ d: count++ === 0 ?
    { results: [{ Id: 1 }], __next: first } : { results: [{ Id: 2 }] } }), { status: 200 }) });
  assert.deepEqual(await sp.all('TSS_PermissionSets', ['Id']), [{ Id: 1 }, { Id: 2 }]);
  for (const next of ['https://evil.invalid/_api/x', first]) {
    let requests = 0;
    const denied = new SharePointReader(config, 'token', { fetchImpl: async () => {
      requests++;
      return new Response(JSON.stringify({ d: { results: [], __next: next } }), { status: 200 });
    } });
    await assert.rejects(denied.all('TSS_PermissionSets', ['Id']));
    assert.ok(requests <= 2);
  }
});
