const { test } = require('node:test');
const assert = require('node:assert/strict');
const { checkTicketCancellation } = require('../../../scripts/sharepoint/check-ticket-cancellation-console.js');

const key = 'ticket-sla:3075:Cancelled:tkt-cancel-3075-1';
const client = (status) => ({
  getTicket: async () => ({ Id: 3075, TicketCode: 'TSS-202609-0042', Status: status }),
  getVersions: async () => status === 'Cancelled'
    ? [{ VersionLabel: '4.0', Status: 'Cancelled', Editor: { Email: 'minhnv@ctin.vn' } }, { VersionLabel: '3.0', Status: 'Cancelled', Editor: { Email: 'x@ctin.vn' } }, { VersionLabel: '2.0', Status: 'New' }]
    : [{ VersionLabel: '2.0', Status: 'New' }],
  getActivities: async () => [
    { Id: 1, IdempotencyKey: key, PersistenceState: status === 'Cancelled' ? 'Completed' : 'Pending', Author: { EMail: 'DatNT@ctin.vn' } },
    { Id: 2, IdempotencyKey: `${key}:failure`, Author: { EMail: 'minhnv@ctin.vn' } },
    { Id: 3, IdempotencyKey: 'ticket-sla:3075:Reopened:x', Author: { EMail: 'y@ctin.vn' } },
  ],
});

test('reports requester from the journal and applier from the first Cancelled version', async () => {
  const r = await checkTicketCancellation({ ticketId: 3075, expectedActorEmail: 'datnt@ctin.vn', client: client('Cancelled') });
  assert.equal(r.isCancelled, true);
  assert.equal(r.cancelledVersion, '3.0');
  assert.equal(r.appliedBy, 'x@ctin.vn');
  assert.deepEqual(r.requestedBy, ['datnt@ctin.vn']);
  assert.equal(r.requestedByExpected, true);
  assert.equal(r.appliedByExpected, false);
  assert.equal(r.failureCount, 1);
  assert.equal(r.pendingJournals, 0);
});

test('flags a still-pending cancel', async () => {
  const r = await checkTicketCancellation({ ticketId: 3075, client: client('New') });
  assert.equal(r.isCancelled, false);
  assert.equal(r.pendingJournals, 1);
  assert.equal(r.appliedBy, undefined);
});
