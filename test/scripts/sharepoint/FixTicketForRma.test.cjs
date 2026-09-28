const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fixTicketForRma, createBrowserClient } = require('../../../scripts/sharepoint/fix-ticket-for-rma-console.js');

function fixture() {
  let ticket = { Id: 3059, TicketCode: 'TSS-202609-0026', TicketType: 'Service Request', Status: 'Resolved', SerialNumber: 'FIC293504CH', CustomerId: { Id: 2147 }, ProjectId: { Id: 143 }, DeviceId: null, __metadata: { etag: '"5"' } };
  const device = { Id: 99, DeviceCode: 'DEV-99', SerialNumberNormalized: 'FIC293504CH', Status: 'Operating', VendorId: { Id: 7 } };
  const writes = [];
  const client = {
    getTicket: async () => ticket,
    getDevices: async () => [device],
    getProject: async () => ({ Id: 143, ProjectCode: 'LIVNCBB24161', CustomerId: { Id: 2147 }, DeviceId: { results: [{ Id: 99 }] } }),
    getVendor: async () => ({ IsActive: true, VendorID: 'V-7', VendorName: 'Vendor' }),
    getActiveCases: async () => [],
    update: async (etag, changes) => {
      writes.push({ etag, changes });
      ticket = { ...ticket, TicketType: changes.TicketType, DeviceId: { Id: changes.DeviceIdId } };
    },
  };
  return { client, writes };
}
const run = (client, apply) => fixTicketForRma({ ticketCode: 'TSS-202609-0026', client, apply });

test('preview never writes; apply updates only two fields with the observed ETag and verifies', async () => {
  const f = fixture();
  assert.deepEqual((await run(f.client, false)).changes, { TicketType: 'Incident', DeviceIdId: 99 });
  assert.equal(f.writes.length, 0);
  assert.equal((await run(f.client, true)).verified, true);
  assert.deepEqual(f.writes, [{ etag: '"5"', changes: { TicketType: 'Incident', DeviceIdId: 99 } }]);
  await run(f.client, true);
  assert.equal(f.writes.length, 1);
});

test('blocks ambiguous serial, wrong project, inactive vendor and active RMA before writing', async () => {
  for (const override of [
    { getDevices: async () => [{ Id: 1 }, { Id: 2 }] },
    { getProject: async () => ({ Id: 143, ProjectCode: 'OTHER' }) },
    { getVendor: async () => ({ IsActive: false }) },
    { getActiveCases: async () => [{ Id: 5, Status: 'Draft', ActiveDeviceKey: 'DEVICE:99' }] },
  ]) {
    const f = fixture();
    Object.assign(f.client, override);
    await assert.rejects(run(f.client, true));
    assert.equal(f.writes.length, 0);
  }
});

test('rejects mistyped target and nonboolean apply', async () => {
  const f = fixture();
  await assert.rejects(fixTicketForRma({ ticketCode: 'SS-202609-0026', client: f.client }));
  await assert.rejects(run(f.client, 'true'));
  assert.equal(f.writes.length, 0);
});

test('reports a committed write distinctly if readback fails', async () => {
  const f = fixture();
  const update = f.client.update;
  f.client.update = async (...args) => {
    await update(...args);
    f.client.getTicket = async () => { throw new Error('Network unavailable'); };
  };
  const result = await run(f.client, true);
  assert.equal(result.applied, true);
  assert.equal(result.verified, false);
});

test('HTTP update uses MERGE, digest and exact ETag; 412 is not retried', async () => {
  const calls = [];
  const client = createBrowserClient({ fetchImpl: async (url, init) => {
    calls.push({ url, init });
    return calls.length === 1
      ? { ok: true, text: async () => JSON.stringify({ d: { GetContextWebInformation: { FormDigestValue: 'digest' } } }) }
      : { ok: false, status: 412, text: async () => 'Conflict' };
  } });
  await assert.rejects(client.update('"5"', { TicketType: 'Incident', DeviceIdId: 99 }), /412/);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].init.headers['IF-MATCH'], '"5"');
  assert.equal(calls[1].init.headers['X-HTTP-Method'], 'MERGE');
  assert.equal(calls[1].init.headers['X-RequestDigest'], 'digest');
  assert.match(calls[1].url, /items\(3059\)/);
});
