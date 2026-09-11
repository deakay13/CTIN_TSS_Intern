const { test } = require('node:test');
const assert = require('node:assert/strict');
const fix = require('../../../.docs/knowledge/sharepoint/import-data/fix-project-device-reconciliation-20260910.console.js');
const logger = { log() {}, warn() {}, error() {}, table() {} };
const vendors = [{ Id: 201, VendorID: 'Sophos', IsActive: true }, { Id: 202, VendorID: 'MTECH', IsActive: true }];
function fixture(options = {}) {
  const devices = new Map(fix.TARGET_ROWS.map(t => [t.id, {
    Id: t.id, SerialNumberNormalized: t.serialNumber, VendorId: { Id: 99, VendorID: t.changes.VendorId?.before || 'Cisco' },
    SupportStartAt: '2023-05-14T17:00:00Z', SupportEndAt: '2024-05-14', OtherField: 'preserved'
  }]));
  const calls = [], versions = new Map(), reads = new Map();
  const response = (status, body, etag) => ({ ok: status >= 200 && status < 300, status,
    json: async () => body, text: async () => JSON.stringify(body), headers: { get: name => name === 'ETag' ? etag : null } });
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, ...init });
    if (url.includes('TSS_Vendor')) {
      const code = decodeURIComponent(url).includes("'Sophos'") ? 'Sophos' : 'MTECH';
      return response(200, { value: options.vendorRows ? options.vendorRows(code) : vendors.filter(v => v.VendorID === code) });
    }
    if (url.includes('contextinfo')) return response(200, { d: { GetContextWebInformation: { FormDigestValue: 'digest' } } });
    const id = Number(url.match(/items\((\d+)\)/)[1]);
    const body = devices.get(id);
    const version = versions.get(id) || 1;
    if (init.method === 'POST') {
      assert.equal(init.headers['IF-MATCH'], '"' + version + '"');
      assert.equal(init.headers['X-HTTP-Method'], 'MERGE');
      if (options.writeStatus) return response(options.writeStatus, 'blocked');
      if (options.networkError) throw new Error('connection lost');
      const payload = JSON.parse(init.body);
      assert.ok(Object.keys(payload).every(k => ['VendorIdId','SupportStartAt','SupportEndAt'].includes(k)));
      if (!options.ignoreWrite) {
        for (const [field, value] of Object.entries(payload)) {
          if (field === 'VendorIdId') body.VendorId = { ...vendors.find(v => v.Id === value) };
          else body[field] = value;
        }
      }
      versions.set(id, version + 1);
      return response(204, null);
    }
    reads.set(id, (reads.get(id) || 0) + 1);
    if (options.beforeRead) options.beforeRead(id, reads.get(id), body);
    return response(200, structuredClone(body), options.noEtag ? '' : '"' + (versions.get(id) || 1) + '"');
  };
  const run = (apply = false, extra = {}) => fix.fixProjectDeviceReconciliation20260910({ apply,
    confirmationCode: fix.APPLY_CONFIRMATION_CODE, fetchImpl, logger, downloadCsv: false, ...extra });
  return { run, calls, devices };
}
test('fixed scope is 26 IDs and 30 field changes; manifest immutable', () => {
  assert.equal(fix.TARGET_ROWS.length, 26);
  assert.equal(new Set(fix.TARGET_ROWS.map(t => t.id)).size, 26);
  const counts = {};
  for (const t of fix.TARGET_ROWS) for (const field of Object.keys(t.changes)) counts[field] = (counts[field] || 0) + 1;
  assert.deepEqual(counts, { VendorId: 3, SupportStartAt: 24, SupportEndAt: 3 });
  assert.ok(Object.isFrozen(fix.TARGET_ROWS[0].changes.VendorId));
});
test('date handling uses Vietnam calendar regardless of UTC previous day', () => {
  assert.equal(fix.dateKey('2023-05-14T17:00:00Z'), '2023-05-15');
  assert.equal(fix.dateKey('2023-05-15T00:00:00+07:00'), '2023-05-15');
  assert.equal(fix.dateKey('2024-05-14'), '2024-05-14');
});
test('dry run issues only GETs, checks all 26 rows and proper expanded lookup', async () => {
  const f = fixture(); const r = await f.run();
  assert.equal(r.summary.ready, 26); assert.equal(r.summary.conflicts, 0);
  assert.ok(f.calls.every(c => c.method === 'GET'));
  assert.ok(f.calls.filter(c => c.url.includes('TSS_Devices')).every(c => c.url.includes('VendorId/Id,VendorId/VendorID&$expand=VendorId')));
});
test('apply updates exact fields, preserves others, verifies and safely reruns', async () => {
  const f = fixture(); const result = await f.run(true);
  assert.equal(result.summary.updated, 26); assert.equal(result.summary.verified, 26); assert.equal(result.summary.failed, 0);
  const merges = f.calls.filter(c => c.headers['X-HTTP-Method'] === 'MERGE');
  assert.equal(merges.length, 26);
  assert.equal(merges.reduce((n,c) => n + Object.keys(JSON.parse(c.body)).length, 0), 30);
  assert.equal(f.devices.get(17382).SupportStartAt, '2021-05-30T17:00:00.000Z');
  assert.equal(f.devices.get(17382).SupportEndAt, '2024-05-30');
  assert.equal(f.devices.get(16614).VendorId.Id, 201);
  assert.ok([...f.devices.values()].every(d => d.OtherField === 'preserved'));
  f.calls.length = 0;
  const again = await f.run(true);
  assert.equal(again.summary.alreadyCorrect, 26);
  assert.ok(f.calls.every(c => c.method === 'GET'));
});
test('missing or wrong confirmation fails before requests', async () => {
  const f = fixture();
  await assert.rejects(() => f.run(true, { confirmationCode: '' }), /Cần đúng mã/);
  await assert.rejects(() => f.run('true'), /apply phải/);
  assert.equal(f.calls.length, 0);
});
for (const scenario of ['serial', 'id', 'date', 'vendor', 'etag', 'target-missing', 'target-duplicate', 'target-inactive']) {
  test('preflight prevents all writes on ' + scenario, async () => {
    const opts = {};
    if (scenario === 'etag') opts.noEtag = true;
    if (scenario.startsWith('target')) opts.vendorRows = code => scenario === 'target-missing' ? [] :
      scenario === 'target-duplicate' ? [vendors[0], vendors[0]] : [{ ...vendors.find(v => v.VendorID === code), IsActive: false }];
    const f = fixture(opts);
    if (scenario === 'serial') f.devices.get(16614).SerialNumberNormalized = 'other';
    if (scenario === 'id') f.devices.get(16614).Id = 42;
    if (scenario === 'date') f.devices.get(17382).SupportStartAt = '2020-01-01';
    if (scenario === 'vendor') f.devices.get(16614).VendorId.VendorID = 'Cisco';
    const result = await f.run(true);
    assert.ok(result.summary.conflicts > 0);
    assert.ok(f.calls.every(c => c.method === 'GET'));
  });
}
test('partly corrected row only sends remaining fields', async () => {
  const f = fixture(); f.devices.get(17382).SupportEndAt = '2024-05-30';
  await f.run(true);
  const write = f.calls.find(c => c.method === 'POST' && c.url.endsWith('items(17382)'));
  assert.deepEqual(Object.keys(JSON.parse(write.body)).sort(), ['SupportStartAt','VendorIdId']);
});
test('reread catches changes after preflight and stops before first MERGE', async () => {
  const f = fixture({ beforeRead(id, n, body) { if (id === 16614 && n === 2) body.VendorId.VendorID = 'changed'; } });
  const result = await f.run(true);
  assert.equal(result.summary.failed, 1);
  assert.equal(f.calls.filter(c => c.headers['X-HTTP-Method']).length, 0);
});
for (const option of [{writeStatus:412}, {writeStatus:403}, {networkError:true}, {ignoreWrite:true}]) {
  test('stops without automatic write retry on ' + JSON.stringify(option), async () => {
    const f = fixture(option); const result = await f.run(true);
    assert.equal(result.summary.failed, 1);
    assert.equal(result.summary.verified, 0);
    assert.equal(f.calls.filter(c => c.headers['X-HTTP-Method']).length, 1);
    assert.equal(result.results.filter(r => r.status === 'not-attempted').length, 25);
  });
}
