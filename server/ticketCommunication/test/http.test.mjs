import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createGatewayServer } from '../http-server.mjs';
import { loadConfig } from '../config.mjs';
import { boundedRequest } from '../http-client.mjs';
import { config, command } from './fixtures.mjs';

test('HTTP endpoint enforces method, JSON, bounded body and exact CORS before dispatch', async t => {
  let calls = 0;
  const server = createGatewayServer(config, async input => { calls++; return { status: 200, body: { key: input.messageKey } }; });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }));
  const url = `http://127.0.0.1:${server.address().port}/api/ticket-communication/outbound`;
  const post = (body, headers = {}, method = 'POST', path = url) => fetch(path, {
    method, headers: { 'Content-Type': 'application/json', ...headers }, ...(method === 'GET' ? {} : { body }),
  });
  assert.equal((await post('{}', { Origin: 'https://evil.invalid' })).status, 403);
  assert.equal((await post('bad')).status, 400);
  assert.equal((await post('{}', { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await post('x'.repeat(8193))).status, 413);
  assert.equal((await post(undefined, {}, 'GET')).status, 405);
  assert.equal((await post('{}', {}, 'POST', url + '/other')).status, 404);
  assert.equal(calls, 0);
  const preflight = await fetch(url, { method: 'OPTIONS', headers: { Origin: config.origins[0],
    'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization,content-type' } });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), config.origins[0]);
  const valid = await post(JSON.stringify(command), { Origin: config.origins[0] });
  assert.equal(valid.status, 200);
  assert.equal(valid.headers.get('cache-control'), 'no-store');
  assert.equal(calls, 1);
});
test('bounded reader cancels oversized and stalled upstream responses', async () => {
  let canceled = false;
  const large = () => Promise.resolve(new Response(new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(32)); }, cancel() { canceled = true; },
  })));
  await assert.rejects(boundedRequest('https://test.invalid', {}, { fetchImpl: large, maxBytes: 16 }));
  assert.equal(canceled, true);
  const stalled = () => Promise.resolve(new Response(new ReadableStream({ start() {}, cancel() { canceled = true; } })));
  // A live timer keeps the test running while AbortSignal.timeout's timer is unref'ed.
  const keepAlive = setInterval(() => {}, 50);
  try { await assert.rejects(boundedRequest('https://test.invalid', {}, { fetchImpl: stalled, timeoutMs: 20 })); }
  finally { clearInterval(keepAlive); }
});
test('deployment config has no default credential or private URL and rejects unsafe endpoints', () => {
  assert.throws(() => loadConfig({}));
  const env = { TKT_COMM_TENANT_ID: config.tenantId, TKT_COMM_CLIENT_ID: config.clientId,
    TKT_COMM_AUDIENCE: config.audience, TKT_COMM_SCOPE: config.scope, TKT_COMM_CLIENT_SECRET: 'fixture',
    TKT_COMM_FLOW_URL: 'https://region.logic.azure.com/workflows/test?sig=fixture',
    TKT_COMM_ALLOWED_ORIGINS: config.origins[0] };
  assert.equal(loadConfig(env).siteUrl, config.siteUrl);
  for (const url of ['http://region.logic.azure.com/test', 'https://evil.invalid/test', 'https://logic.azure.com.evil.invalid/test',
    'https://user:password@region.logic.azure.com/test', 'https://region.logic.azure.com/test#fragment']) {
    assert.throws(() => loadConfig({ ...env, TKT_COMM_FLOW_URL: url }));
  }
  assert.throws(() => loadConfig({ ...env, TKT_COMM_ALLOWED_ORIGINS: '*' }));
});
