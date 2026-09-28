// Run: Get-Content test/scripts/sharepoint/EmailReplyDedup.test.cjs -Raw | node
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const sandbox = { module: { exports: {} }, URL, console: { log() {}, table() {} } };
vm.runInNewContext(fs.readFileSync('scripts/sharepoint/check-email-reply-dedup-console.js', 'utf8'), sandbox);
const { analyze, checkEmailReplyDedup } = sandbox.module.exports;
const intake = { Id: 1, Subject: 'RE: Test', SourceMessageId: 'a', ConfirmedTicketId: { Id: 10 } };
const message = { Id: 1, IntakeId: { Id: 1 }, ConversationId: 'ABC', InternetMessageId: 'a', IsPrimary: true };
const base = {
  TSS_IntakeRequests: [intake], TSS_Tickets: [{ Id: 10, Subject: 'Test' }],
  TSS_IntakeMessages: [message, { ...message, Id: 2, InternetMessageId: 'b', IsPrimary: false }],
};
assert.equal(analyze(base).findings.length, 0, 'valid conversion and reply must not be flagged');
assert.equal(analyze(base).observedReplyConversationsOnSingleIntake, 1);
const split = analyze({ ...base,
  TSS_IntakeRequests: [intake, { ...intake, Id: 2, SourceMessageId: 'c', ConfirmedTicketId: { Id: 11 } }],
  TSS_IntakeMessages: [...base.TSS_IntakeMessages, { ...message, Id: 3, IntakeId: { Id: 2 }, InternetMessageId: 'c' }],
});
assert(split.findings.some((row) => row.kind === 'CONVERSATION_MULTIPLE_INTAKES'));
assert(split.findings.some((row) => row.kind === 'CONVERSATION_MULTIPLE_CONFIRMED_TICKETS'));
assert(analyze({ ...base, TSS_IntakeRequests: [intake, { ...intake, Id: 2 }] }).findings.some((row) => row.kind === 'DUPLICATE_MESSAGE_ID'));
assert.equal(analyze({ ...base, TSS_IntakeMessages: [message, { ...message, Id: 2, ConversationId: 'abc', InternetMessageId: 'b' }] }).conversations.length, 2);

(async () => {
  let requests = 0;
  const mockFetch = async (url, options) => {
    requests++;
    assert.equal(options.method, 'GET');
    assert(url.startsWith('https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat/_api/'));
    if (url.includes('/fields?')) return { ok: true, json: async () => ({ value: [
      { InternalName: 'ID', TypeAsString: 'Counter' },
      { InternalName: 'IntakeId', TypeAsString: 'Lookup' },
    ] }) };
    if (url.includes('TSS_IntakeMessages')) {
      assert(url.includes('IntakeId/Id'));
      assert(url.includes('$expand=IntakeId'));
    }
    return { ok: true, json: async () => ({ value: [{ Id: requests }], 'odata.nextLink': url }) };
  };
  const capped = await checkEmailReplyDedup({ fetchImpl: mockFetch, maxItemsPerList: 2 });
  assert(capped.scans.every((row) => row.count === 2 && !row.complete && row.missingFields.length > 0));
  assert.equal(requests, 9, 'must stop at configured limit');
  const failed = await checkEmailReplyDedup({ fetchImpl: async () => ({ ok: false, status: 403 }) });
  assert(failed.scans.every((row) => row.error && !row.complete));
  const paged = await checkEmailReplyDedup({ fetchImpl: async (url) => ({ ok: true, json: async () =>
    url.includes('/fields?') ? { value: [{ InternalName: 'ID', TypeAsString: 'Counter' }] }
      : url.includes('page=2') ? { d: { results: [{ Id: 2 }] } }
        : { value: [{ Id: 1 }], '@odata.nextLink': url + '&page=2' },
  }) });
  assert(paged.scans.every((row) => row.complete && row.count === 2));
  console.log('PASS: reply grouping, conversion, duplicate IDs, opaque conversation IDs, GET-only, lookup expansion, pagination, caps and permission failures.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
