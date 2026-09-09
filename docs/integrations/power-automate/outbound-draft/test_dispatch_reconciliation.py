"""Execute explicit reconciliation commands through the complete generated WDL."""
import copy
import unittest

from test_dispatch_integration import TenantMock


def existing_provider(tenant, sent=True):
    tenant.command['operation'] = 'ReconcileOutbound'
    tenant.message.update({'DeliveryStatus': 'Processing', 'GraphImmutableId': 'immutable-1'})
    tenant.outbox['Status'] = 'Processing'
    tenant.provider = {'id': 'immutable-1', 'isDraft': not sent,
        'internetMessageHeaders': [
            {'name': 'x-tss-message-key', 'value': tenant.message['MessageKey']},
            {'name': 'x-tss-correlation-id', 'value': tenant.message['CorrelationId']}],
        'sentDateTime': '2026-09-07T01:00:00Z' if sent else None,
        'internetMessageId': '<internet-1>' if sent else None,
        'parentFolderId': 'sent-folder' if sent else 'draft-folder'}


class ExplicitReconciliationTests(unittest.TestCase):
    def assert_no_send_or_claim(self, tenant):
        self.assertFalse({'Claim_outbox', 'Mark_message_processing', 'Create_graph_draft', 'Persist_graph_draft_id',
            'Send_graph_draft', 'Upload_small_attachment', 'Create_upload_session', 'Upload_chunk'} & {name for name, _ in tenant.calls})
        for _, request in tenant.calls:
            if 'office365' in str(request.get('host', {})).lower():
                self.assertEqual(request['parameters']['Method'], 'GET')

    def assert_only_reads(self, tenant):
        self.assert_no_send_or_claim(tenant)
        for name, request in tenant.calls:
            params = request.get('parameters', {})
            self.assertEqual(params.get('parameters/method', params.get('Method', request.get('method'))), 'GET', name)

    def test_no_provider_never_claims_or_sends_for_any_status_or_retry_budget(self):
        for status in ['Pending', 'Processing', 'Failed', 'DeadLetter']:
            for outbox_status in ['Pending', 'Processing', 'Failed', 'Sent']:
                with self.subTest(status=status, outbox_status=outbox_status):
                    tenant = TenantMock()
                    tenant.command['operation'] = 'ReconcileOutbound'
                    tenant.message.update({'DeliveryStatus': status, 'BodyContentUrl': None, 'AttachmentsJson': 'invalid'})
                    tenant.outbox.update({'Status': outbox_status, 'RetryCount': 0, 'MaxRetries': 3})
                    before = copy.deepcopy((tenant.message, tenant.outbox, tenant.thread, tenant.activity))
                    for _ in range(2):
                        response, results = tenant.execute()
                        self.assertEqual(response and response['statusCode'], 202, results)
                        self.assertEqual(response['body']['outcome'], 'Accepted')
                        self.assertEqual(response['body']['safeErrorCode'], 'TKT_COMM_DELIVERY_UNCERTAIN')
                    self.assertEqual((tenant.message, tenant.outbox, tenant.thread, tenant.activity), before)
                    self.assert_only_reads(tenant)

    def test_existing_draft_stays_uncertain_without_writes(self):
        tenant = TenantMock(); existing_provider(tenant, sent=False)
        before = copy.deepcopy((tenant.message, tenant.outbox, tenant.provider))
        for _ in range(2):
            self.assertEqual(tenant.execute()[0]['body']['outcome'], 'Accepted')
        self.assertEqual((tenant.message, tenant.outbox, tenant.provider), before)
        self.assert_only_reads(tenant)

    def test_eventually_visible_sent_copy_completes_once_with_original_keys(self):
        tenant = TenantMock(); existing_provider(tenant)
        tenant.overrides['Read_graph_message'] = {'statusCode': 404}
        self.assertEqual(tenant.execute()[0]['body']['outcome'], 'Accepted')
        self.assert_only_reads(tenant)
        tenant.overrides.clear()
        response, results = tenant.execute()
        self.assertEqual(response and response['body']['outcome'], 'Sent', results)
        self.assertEqual(tenant.message['DeliveryStatus'], 'Sent')
        self.assertEqual(tenant.outbox['Status'], 'Sent')
        self.assertEqual(tenant.message['SentAt'], tenant.provider['sentDateTime'])
        self.assertEqual(tenant.activity['IdempotencyKey'], tenant.command['idempotencyKey'] + ':activity:outbound')
        self.assertEqual(response['body']['idempotencyKey'], tenant.command['idempotencyKey'])
        self.assertEqual(response['body']['correlationId'], tenant.command['correlationId'])
        count = len(tenant.calls)
        self.assertEqual(tenant.execute()[0]['body']['outcome'], 'Sent')
        self.assertTrue(all(name.startswith('Get_') for name, _ in tenant.calls[count:]))
        self.assert_no_send_or_claim(tenant)

    def test_identity_mismatches_reject_before_provider_or_writes(self):
        for field in ['messageKey', 'idempotencyKey', 'correlationId', 'threadKey']:
            tenant = TenantMock(); existing_provider(tenant)
            tenant.command[field] += ' '
            self.assertEqual(tenant.execute()[0]['body']['outcome'], 'Failed')
            self.assert_only_reads(tenant)
            self.assertNotIn('Read_graph_message', [name for name, _ in tenant.calls])

    def test_existing_provider_in_every_message_status_never_enters_new_send(self):
        for status in ['Pending', 'Processing', 'Sent', 'Failed', 'DeadLetter']:
            tenant = TenantMock(); existing_provider(tenant)
            tenant.message['DeliveryStatus'] = status
            response, results = tenant.execute()
            self.assertEqual(response and response['body']['outcome'], 'Sent', results)
            self.assert_no_send_or_claim(tenant)

    def test_post_send_write_failure_is_recoverable_without_send(self):
        for failure in ['Mark_outbox_sent', 'Update_thread_sent', 'Create_sent_activity', 'Mark_message_sent']:
            tenant = TenantMock(); existing_provider(tenant)
            tenant.overrides[failure] = {'statusCode': 500}
            self.assertEqual(tenant.execute()[0]['body']['outcome'], 'Accepted')
            self.assertEqual(tenant.message['DeliveryStatus'], 'Processing')
            tenant.overrides.clear()
            response, results = tenant.execute()
            self.assertEqual(response and response['body']['outcome'], 'Sent', results)
            self.assert_no_send_or_claim(tenant)

    def test_activity_creation_race_can_be_reconciled_without_send(self):
        tenant = TenantMock(); existing_provider(tenant)
        def race(name, request, state):
            tenant.activity = {'Id': 61, 'TicketId': {'Id': 21}, 'ActivityType': 'Communication',
                'Content': 'Email đang chờ gửi', 'IdempotencyKey': 'op-1:activity:outbound', '__metadata': {'etag': '"a1"'}}
            return tenant.row({'results': []})
        tenant.overrides['Get_sent_activity'] = race
        self.assertEqual(tenant.execute()[0]['body']['outcome'], 'Accepted')
        tenant.overrides.clear()
        response, results = tenant.execute()
        self.assertEqual(response and response['body']['outcome'], 'Sent', results)
        self.assertIn('Đã gửi', tenant.activity['Content'])
        self.assert_no_send_or_claim(tenant)


if __name__ == '__main__':
    unittest.main()
