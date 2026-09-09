"""Execute the complete generated workflow against stateful connector boundaries."""
import base64
import copy
import json
import unittest
import urllib.parse
from pathlib import Path

from build_package import HERE, SITE, build_definition
from dispatch_provider import CHUNK_BYTES
from test_dispatch_content import fixtures
from test_wdl_runtime import Parser, lex, run_graph, validate_action_map


def graph():
    template = json.loads((HERE / 'definition.json').read_text(encoding='utf-8'))
    return build_definition(template)['properties']['definition']['actions']


def walk(actions, depth=1):
    for name, action in actions.items():
        yield name, action, depth
        for children in [action.get('actions', {}), action.get('else', {}).get('actions', {}), action.get('default', {}).get('actions', {})]:
            yield from walk(children, depth + 1)
        for case in action.get('cases', {}).values():
            yield from walk(case.get('actions', {}), depth + 1)


def strings(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for item in value.values():
            yield from strings(item)
    elif isinstance(value, list):
        for item in value:
            yield from strings(item)


class TenantMock:
    def __init__(self, audience='Customer'):
        self.fixture = fixtures(audience)
        self.command, self.message, self.ticket, self.thread, self.profile, _, self.read_mocks, self.path = self.fixture
        self.command.update({'contractVersion': '1.0', 'operation': 'SendOutbound', 'threadKey': 'thread-1'})
        if audience == 'Vendor':
            self.command['senderProfileId'] = 9
        self.message.update({'Id': 42, 'IdempotencyKey': 'op-1', 'CorrelationId': 'op-1', 'Direction': 'Outbound',
            'ActorEmail': 'author@ctin.vn',
            'ThreadId': {'Id': 7, 'ThreadKey': 'thread-1'}, 'TicketId': {'Id': 21}, 'DeliveryStatus': 'Pending',
            'NotificationLogId': None, 'GraphImmutableId': None, 'CurrentProviderMessageId': None, '__metadata': {'etag': '"m1"'}})
        self.ticket.update({'Id': 21, 'Status': 'Open', 'CustomerId': {'Id': 2}})
        self.thread.update({'Id': 7, 'TicketId': {'Id': 21}, 'Audience': audience, 'Status': 'Active',
            'MailboxProfileId': {'Id': 9} if audience == 'Vendor' else None, 'RmaCaseId': None,
            'VendorId': {'Id': 17} if audience == 'Vendor' else None, '__metadata': {'etag': '"t1"'}})
        self.profile.update({'Id': 9, 'VendorId': {'Id': 17}, 'IsActive': True, 'SenderMailbox': self.thread['SenderMailbox'], 'ScopeType': 'Global'})
        self.outbox = {'Id': 50, 'EntityKey': 'message-1', 'IdempotencyKey': 'message-1', 'TicketId': {'Id': 21},
            'SourceModule': 'TKT', 'Channel': 'Email', 'ActionType': 'SendEmailReply', 'Status': 'Pending',
            'RetryCount': 0, 'MaxRetries': 3, '__metadata': {'etag': '"o1"'}}
        self.activity = None
        self.provider = None
        self.calls = []
        self.overrides = {}
        self.file_bytes = b'data'
        self.chunks = []

    def record(self, name, request, state):
        self.calls.append((name, copy.deepcopy(request)))
        if name in self.overrides:
            override = self.overrides[name]
            return override(name, request, state) if callable(override) else copy.deepcopy(override)
        return self.default(name, request)

    def default(self, name, request):
        if name == 'Get_message':
            # Assert the actual filter is exact, including the operation's original MessageKey.
            uri = urllib.parse.unquote(request['parameters']['parameters/uri'])
            assert "MessageKey eq '" + self.command['messageKey'].replace("'", "''") + "'" in uri
            return self.row({'results': [self.message]})
        if name == 'Get_thread': return self.row(self.thread)
        if name == 'Get_ticket': return self.row(self.ticket)
        if name == 'Get_sender_profile': return self.row(self.profile)
        if name == 'Get_outbox': return self.row({'results': [self.outbox]})
        if name.startswith('Get_message_'): return self.row(self.message)
        if name == 'Get_outbox_for_sent': return self.row(self.outbox)
        if name == 'Get_thread_for_sent': return self.row(self.thread)
        if name == 'Get_sent_activity': return self.row({'results': [self.activity] if self.activity else []})
        if name == 'Get_customer_region': return self.row({'results': [{'Id': 2, 'Region': 'Miền Bắc'}]})
        if name == 'Get_ticket_project_text': return self.row({'ProjectSnapshotJson': '{"code":"PROJECT-1"}'})
        if name == 'Get_attachment_metadata': return self.row({'Exists': True, 'Length': str(len(self.file_bytes))})
        if name == 'Get_attachment_content': return {'statusCode': 200, 'body': {'$content': base64.b64encode(self.file_bytes).decode()}}
        if name in self.read_mocks: return copy.deepcopy(self.read_mocks[name])
        if name in ['Claim_outbox', 'Mark_outbox_sent']:
            return self.merge(self.outbox, request)
        if name in ['Mark_message_processing', 'Persist_graph_draft_id', 'Mark_message_sent']:
            return self.merge(self.message, request)
        if name == 'Update_thread_sent': return self.merge(self.thread, request)
        if name == 'Update_sent_activity': return self.merge(self.activity, request)
        if name == 'Create_sent_activity':
            if self.activity: return {'statusCode': 409}
            assert isinstance(request['parameters']['parameters/body'], str)
            self.activity = json.loads(request['parameters']['parameters/body'])
            self.activity.update({'Id': 61, 'TicketId': {'Id': self.activity.pop('TicketIdId')}, '__metadata': {'etag': '"a1"'}})
            return self.row(self.activity, 201)
        if name == 'Create_graph_draft':
            assert self.provider is None, 'A second Graph draft was created'
            payload = json.loads(request['parameters']['Body'])
            assert payload['body']['content'] == '<p>Support</p>'
            self.provider = {'id': 'immutable-1', 'isDraft': True, 'internetMessageHeaders': payload['internetMessageHeaders']}
            return {'statusCode': 201, 'body': copy.deepcopy(self.provider)}
        if name == 'Send_graph_draft':
            assert self.message['GraphImmutableId'] == 'immutable-1', 'Sent before durable identity'
            assert self.message['DeliveryStatus'] == 'Processing'
            assert self.provider['isDraft'], 'Draft was sent twice'
            self.provider.update({'isDraft': False, 'sentDateTime': '2026-09-07T01:00:00Z', 'internetMessageId': '<internet-1>', 'parentFolderId': 'sent-folder'})
            return {'statusCode': 202}
        if name == 'Read_graph_message': return {'statusCode': 200, 'body': copy.deepcopy(self.provider)} if self.provider else {'statusCode': 404}
        if name == 'Read_sent_folder': return {'statusCode': 200, 'body': {'id': 'sent-folder'}}
        if name == 'Upload_small_attachment':
            payload = json.loads(request['parameters']['Body'])
            assert base64.b64decode(payload['contentBytes']) == self.file_bytes
            return {'statusCode': 201, 'body': {'id': 'attachment-1'}}
        if name == 'Create_upload_session': return {'statusCode': 201, 'body': {'uploadUrl': 'https://outlook.office.com/upload/session?token=mock-only'}}
        if name == 'Upload_chunk':
            assert 'Authorization' not in request['headers']
            assert int(request['headers']['Content-Length']) == len(request['body'])
            start = sum(len(c) for c in self.chunks)
            self.chunks.append(request['body'])
            end = start + len(request['body'])
            assert request['headers']['Content-Range'] == f'bytes {start}-{end - 1}/{len(self.file_bytes)}'
            return {'statusCode': 201 if end == len(self.file_bytes) else 200}
        raise AssertionError('Unmocked connector: ' + name)

    @staticmethod
    def row(value, status=200): return {'statusCode': status, 'body': {'d': copy.deepcopy(value)}}

    @staticmethod
    def merge(row, request):
        p = request['parameters']
        if p['parameters/headers']['IF-MATCH'] != row['__metadata']['etag']: return {'statusCode': 412}
        assert request['retryPolicy'] == {'type': 'none'}
        assert p['parameters/headers']['X-HTTP-Method'] == 'MERGE'
        assert isinstance(p['parameters/body'], str)
        payload = json.loads(p['parameters/body'])
        for field in ['NotificationLogId', 'TicketId']:
            if field + 'Id' in payload: payload[field] = {'Id': payload.pop(field + 'Id')}
        row.update(payload)
        row['__metadata']['etag'] = row['__metadata']['etag'][:-1] + '+1"'
        return {'statusCode': 204}

    def execute(self):
        actions = graph()
        mocks = {name: self.record for name, action, _ in walk(actions) if action['type'] in ['OpenApiConnection', 'Http']}
        return run_graph(actions, copy.deepcopy(self.command), mocks)

    def sent_count(self): return sum(name == 'Send_graph_draft' for name, _ in self.calls)

    def attachment(self, size):
        self.file_bytes = b'x' * size
        self.message['AttachmentsJson'] = json.dumps([{'attachmentKey': 'att-1', 'fileName': 'log.txt', 'size': size,
            'url': self.path + '/attachments/att-1-log.txt', 'archiveStatus': 'Succeeded'}])


class GeneratedDispatchTests(unittest.TestCase):
    def test_all_generated_actions_and_expressions_are_valid(self):
        actions = graph()
        validate_action_map(actions)
        entries = list(walk(actions))
        self.assertLessEqual(len(entries), 500)
        self.assertLessEqual(max(depth for _, _, depth in entries), 8)
        for name, action, _ in entries:
            self.assertLessEqual(len(name), 80)
            # Each node's own properties, excluding nested action maps already walked.
            own = {key: value for key, value in action.items() if key not in ['actions', 'else', 'cases', 'default']}
            for value in strings(own):
                if not value.startswith('@'): continue
                self.assertLessEqual(len(value), 8192, name)
                parser = Parser(lex(value[1:])); parser.parse()
                self.assertEqual(parser.pos, len(parser.tokens), (name, value))

    def test_full_customer_dispatch_and_terminal_duplicate(self):
        tenant = TenantMock()
        response, results = tenant.execute()
        self.assertEqual(response and response['statusCode'], 200, {k: v for k, v in results.items() if v.get('status') == 'Failed'})
        self.assertEqual(response['body']['outcome'], 'Sent')
        self.assertEqual(tenant.outbox['Status'], 'Sent')
        self.assertEqual(tenant.message['DeliveryStatus'], 'Sent')
        self.assertEqual(tenant.activity['IdempotencyKey'], 'op-1:activity:outbound')
        self.assertEqual(json.loads(tenant.activity['NewValueJson'])['actorEmail'], 'author@ctin.vn')
        names = [name for name, _ in tenant.calls]
        self.assertLess(names.index('Persist_graph_draft_id'), names.index('Send_graph_draft'))
        self.assertLess(names.index('Create_sent_activity'), names.index('Mark_message_sent'))
        self.assertEqual(tenant.execute()[0]['body']['outcome'], 'Sent')
        self.assertEqual(tenant.sent_count(), 1)

    def test_vendor_global_and_unsupported_service(self):
        tenant = TenantMock('Vendor')
        response, results = tenant.execute()
        self.assertEqual(response and response['statusCode'], 200, results)
        tenant = TenantMock('Vendor'); tenant.profile['ScopeType'] = 'Service'
        self.assertEqual(tenant.execute()[0]['statusCode'], 501)
        self.assertEqual(tenant.sent_count(), 0)

    def test_graph_id_persistence_failure_prevents_send(self):
        tenant = TenantMock(); tenant.overrides['Persist_graph_draft_id'] = {'statusCode': 412}
        response, _ = tenant.execute()
        self.assertEqual(response['body']['outcome'], 'Accepted')
        self.assertEqual(tenant.sent_count(), 0)
        self.assertEqual(tenant.outbox['Status'], 'Processing')
        tenant.overrides.clear()
        self.assertEqual(tenant.execute()[0]['statusCode'], 409)
        self.assertEqual(sum(name == 'Create_graph_draft' for name, _ in tenant.calls), 1)

    def test_send_timeout_after_acceptance_is_reconciled_without_resend(self):
        tenant = TenantMock()
        def timeout(name, request, state):
            tenant.default(name, request)
            return {'timeout': True}
        tenant.overrides['Send_graph_draft'] = timeout
        response, _ = tenant.execute()
        self.assertEqual(response['body']['outcome'], 'Sent')
        self.assertEqual(tenant.execute()[0]['body']['outcome'], 'Sent')
        self.assertEqual(tenant.sent_count(), 1)

    def test_accepted_but_unproven_send_stays_processing_on_retry(self):
        tenant = TenantMock(); tenant.overrides['Send_graph_draft'] = {'statusCode': 202}
        self.assertEqual(tenant.execute()[0]['body']['outcome'], 'Accepted')
        self.assertEqual(tenant.message['DeliveryStatus'], 'Processing')
        tenant.command['operation'] = 'RetryOutbound'
        self.assertEqual(tenant.execute()[0]['body']['outcome'], 'Accepted')
        self.assertEqual(tenant.sent_count(), 1)

    def test_after_send_write_failure_is_repaired_with_existing_id(self):
        for failed in ['Mark_outbox_sent', 'Update_thread_sent', 'Create_sent_activity', 'Mark_message_sent']:
            with self.subTest(failed=failed):
                tenant = TenantMock(); tenant.overrides[failed] = {'statusCode': 500}
                self.assertEqual(tenant.execute()[0]['body']['outcome'], 'Accepted')
                self.assertEqual(tenant.message['DeliveryStatus'], 'Processing')
                tenant.overrides.clear(); tenant.command['operation'] = 'RetryOutbound'
                response, results = tenant.execute()
                self.assertEqual(response and response['body']['outcome'], 'Sent', results)
                self.assertEqual(tenant.sent_count(), 1)

    def test_small_and_large_attachment_bytes_and_order(self):
        for size in [0, 4, 3000000, 20 * 1024 * 1024]:
            with self.subTest(size=size):
                tenant = TenantMock(); tenant.attachment(size)
                response, results = tenant.execute()
                self.assertEqual(response and response['body']['outcome'], 'Sent', {k: v.get('error') for k, v in results.items() if v.get('status') == 'Failed'})
                if size >= 3000000:
                    self.assertEqual(b''.join(tenant.chunks), tenant.file_bytes)
                    self.assertTrue(all(len(chunk) <= CHUNK_BYTES for chunk in tenant.chunks))

    def test_attachment_change_after_validation_prevents_send(self):
        tenant = TenantMock(); tenant.attachment(4)
        tenant.overrides['Get_attachment_content'] = {'statusCode': 200, 'body': {'$content': base64.b64encode(b'changed').decode()}}
        self.assertEqual(tenant.execute()[0]['body']['outcome'], 'Accepted')
        self.assertEqual(tenant.sent_count(), 0)

    def test_foreign_upload_session_is_never_called(self):
        tenant = TenantMock(); tenant.attachment(3000000)
        tenant.overrides['Create_upload_session'] = {'statusCode': 201, 'body': {'uploadUrl': 'https://evil.test/steal'}}
        self.assertEqual(tenant.execute()[0]['body']['outcome'], 'Accepted')
        self.assertEqual(tenant.sent_count(), 0)
        self.assertEqual(tenant.chunks, [])

    def test_closed_thread_blocks_new_send(self):
        tenant = TenantMock(); tenant.thread['Status'] = 'Closed'
        self.assertEqual(tenant.execute()[0]['statusCode'], 400)
        self.assertEqual(tenant.sent_count(), 0)

    def test_wrong_proof_header_cannot_mark_sent(self):
        tenant = TenantMock()
        def wrong(name, request, state):
            proof = copy.deepcopy(tenant.provider)
            proof['internetMessageHeaders'][0]['value'] = 'different-message'
            return {'statusCode': 200, 'body': proof}
        tenant.overrides['Read_graph_message'] = wrong
        self.assertEqual(tenant.execute()[0]['body']['outcome'], 'Accepted')
        self.assertEqual(tenant.message['DeliveryStatus'], 'Processing')

    def test_region_project_and_exclusive_expiry(self):
        for scope, key, expected in [('Region', 'miền bắc', 200), ('Region', 'Toàn quốc', 400),
            ('Project', 'project-1', 200), ('Project', '20', 400)]:
            with self.subTest(scope=scope, key=key):
                tenant = TenantMock('Vendor'); tenant.profile.update({'ScopeType': scope, 'ScopeKey': key})
                response, results = tenant.execute()
                self.assertEqual(response and response['statusCode'], expected, results)
        tenant = TenantMock('Vendor'); tenant.profile['EffectiveTo'] = '2026-09-07T00:00:00Z'
        self.assertEqual(tenant.execute()[0]['statusCode'], 400)
        self.assertEqual(tenant.sent_count(), 0)

    def test_reconciliation_preserves_closed_thread_and_later_timestamps(self):
        tenant = TenantMock(); tenant.overrides['Mark_message_sent'] = {'statusCode': 500}
        self.assertEqual(tenant.execute()[0]['body']['outcome'], 'Accepted')
        tenant.thread.update({'Status': 'Closed', 'LastMessageAt': '2026-09-08T00:00:00Z', 'LastOutboundAt': '2026-09-08T00:00:00Z'})
        tenant.overrides.clear()
        self.assertEqual(tenant.execute()[0]['body']['outcome'], 'Sent')
        self.assertEqual(tenant.thread['Status'], 'Closed')
        self.assertEqual(tenant.thread['LastMessageAt'], '2026-09-08T00:00:00Z')
        self.assertEqual(tenant.thread['LastOutboundAt'], '2026-09-08T00:00:00Z')
        self.assertEqual(tenant.sent_count(), 1)

    def test_create_timeout_cannot_create_again(self):
        tenant = TenantMock()
        def timeout(name, request, state):
            tenant.default(name, request)
            return {'timeout': True}
        tenant.overrides['Create_graph_draft'] = timeout
        self.assertEqual(tenant.execute()[0]['body']['outcome'], 'Accepted')
        self.assertEqual(tenant.execute()[0]['statusCode'], 409)
        self.assertEqual(sum(name == 'Create_graph_draft' for name, _ in tenant.calls), 1)
        self.assertEqual(tenant.sent_count(), 0)


if __name__ == '__main__': unittest.main()
