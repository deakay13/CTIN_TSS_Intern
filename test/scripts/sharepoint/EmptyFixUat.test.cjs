const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const sandbox = { module: { exports: {} }, URL, console: { log() {}, table() {} } };
vm.runInNewContext(fs.readFileSync('scripts/sharepoint/check-emptyfix-uat-console.js', 'utf8'), sandbox);
const { createClient, evaluateCase } = sandbox.module.exports;

function baseData(overrides = {}) {
  const intake = { Id: 1, IntakeCode: 'INT-1', Status: 'New' };
  const message = { Id: 1, IntakeId: { Id: 1 }, ConversationId: 'conversation-1', IsPrimary: true, SequenceNo: 1, InternetMessageId: 'm-1', IdempotencyKey: 'm-1' };
  return {
    intakeId: 1,
    intake,
    intakes: [intake],
    intakeMessages: [message],
    conversationMessages: [message],
    conversationId: 'conversation-1',
    ticketId: null,
    ticket: null,
    threads: [],
    ticketMessages: [],
    incomplete: false,
    ...overrides,
  };
}

const case2Data = baseData({
  conversationMessages: [
    { Id: 1, IntakeId: { Id: 1 }, ConversationId: 'conversation-1', IsPrimary: true, SequenceNo: 1, InternetMessageId: 'm-1', IdempotencyKey: 'm-1' },
    { Id: 2, IntakeId: { Id: 1 }, ConversationId: 'conversation-1', IsPrimary: false, SequenceNo: 2, InternetMessageId: 'm-2', IdempotencyKey: 'm-2' },
  ],
});
const case2 = evaluateCase('case2', case2Data, {
  snapshot: { intakeIds: [1], intakeMessageIds: [1], intakeMessageCount: 1, ticketMessageIds: [], ticketMessageCount: 0 },
}, {});
assert(case2.checks.every((check) => check.passed), 'case2 should pass with one new Intake reply');

const case3Data = baseData({
  intake: { Id: 1, IntakeCode: 'INT-1', Status: 'Confirmed', ConfirmedTicketId: { Id: 10 } },
  intakes: [{ Id: 1, IntakeCode: 'INT-1', Status: 'Confirmed', ConfirmedTicketId: { Id: 10 } }],
  ticketId: 10,
  ticket: { Id: 10, TicketCode: 'TSS-1', Status: 'In Progress', Modified: 'same' },
  threads: [{ Id: 20, ThreadKey: 'TKT-10-CUSTOMER', Audience: 'Customer', HasNewInbound: true }],
  ticketMessages: [{ Id: 30, MessageKey: 'INTMAIL-1', Direction: 'Inbound', ArchiveStatus: 'Succeeded', DeliveryStatus: 'Received', OriginalEmlUrl: { Url: 'https://archive/original.eml' }, BodyContentUrl: { Url: 'https://archive/body.html' } }],
});
const case3 = evaluateCase('case3', case3Data, {
  snapshot: {
    intakeIds: [1], intakeMessageIds: [1], intakeMessageCount: 1,
    ticketMessageIds: [], ticketMessageCount: 0,
    ticket: { Id: 10, Status: 'In Progress', Modified: 'same' },
    customerThreads: [{ Id: 20, HasNewInbound: false }],
  },
}, {});
assert(case3.checks.every((check) => check.passed), 'case3 should pass with an archived inbound Ticket message');

(async () => {
  let requestedUrl = '';
  const client = createClient({
    siteUrl: 'https://ctinhn.sharepoint.com/sites/TestSite',
    fetchImpl: async (url) => {
      requestedUrl = url;
      return { ok: true, text: async () => JSON.stringify({}) };
    },
  });
  await client.item('TSS_IntakeRequests', 123, 'Id,ConfirmedTicketId/Id', 'ConfirmedTicketId');
  assert(requestedUrl.includes("getByTitle('TSS_IntakeRequests')/items(123)?$select="), 'item URL must keep the list title and item path intact');
  assert(!requestedUrl.includes('%26'), 'query separators must not be encoded into the list title');
  console.log('PASS: EmptyFix UAT case2/case3 data checks, baseline deltas and REST URL construction.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
