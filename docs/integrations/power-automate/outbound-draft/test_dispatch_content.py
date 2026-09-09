import base64
import copy
import json
import unittest

from build_package import branch
from dispatch_common import ARCHIVE_ROOT, sanitize_actions
from dispatch_content import VARIABLES, build_content_actions
from test_wdl_runtime import run_graph


def addresses(*values):
    return json.dumps([{'address': value, 'source': 'Manual'} for value in values])


def fixtures(audience='Customer'):
    path = ARCHIVE_ROOT + '/ticket/TKT-1/thread/thread-1/message/message-1'
    sender = 'flow.erp@ctin.vn' if audience == 'Customer' else 'support@vendor.test'
    command = {'audience': audience, 'messageKey': 'message-1', 'idempotencyKey': 'op-1', 'correlationId': 'op-1'}
    message = {'MessageKey': 'message-1', 'FromAddress': sender, 'Subject': 'Re: Support', 'ArchiveStatus': 'Succeeded',
        'BodyContentUrl': {'Url': path + '/body.html'}, 'ToRecipientsJson': addresses('client@example.test') if audience == 'Customer' else addresses('engineer@vendor.test'),
        'CcRecipientsJson': '[]', 'ReplyToJson': '[]', 'AttachmentsJson': '[]'}
    ticket = {'TicketCode': 'TKT-1', 'RequesterEmail': 'client@example.test', 'DeviceId': {'Id': 10}, 'ProjectId': {'Id': 20}}
    thread = {'ThreadKey': 'thread-1', 'SenderMailbox': sender, 'VendorId': {'Id': 17}}
    profile = {'ToRecipientsJson': addresses('engineer@vendor.test'), 'CcRecipientsJson': addresses('copy@vendor.test'), 'ReplyToJson': addresses('reply@vendor.test')}
    seed = {'Get_message': {'body': {'d': {'results': [message]}}}, 'Get_thread': {'body': {'d': thread}},
        'Get_ticket': {'body': {'d': ticket}}, 'Get_sender_profile': {'body': {'d': profile}}}
    mocks = {'Get_body_content': {'statusCode': 200, 'body': {'$content': base64.b64encode(b'<p>Support</p>').decode()}},
        'Get_device_vendor': {'statusCode': 200, 'body': {'d': {'VendorId': {'Id': 17}}}},
        'Get_project_vendor': {'statusCode': 200, 'body': {'d': {'VendorId': {'Id': 17}}}},
        'Get_profile_page': {'statusCode': 200, 'body': {'d': {'results': [profile]}}},
        'Get_attachment_metadata': {'statusCode': 200, 'body': {'d': {'Exists': True, 'Length': '4'}}}}
    return command, message, ticket, thread, profile, seed, mocks, path


def execute(f):
    command, _, _, _, _, seed, mocks, _ = f
    success = {'type': 'Response', 'inputs': {'statusCode': 200, 'body': {
        'to': "@variables('ToGraph')", 'cc': "@variables('CcGraph')", 'reply': "@variables('ReplyGraph')",
        'body': "@outputs('Body_html')", 'attachments': "@variables('PreparedAttachments')"}}}
    graph = branch(*build_content_actions().items(), ('Content_ready', success))
    return run_graph(graph, command, mocks, seed, variables={k: copy.deepcopy(v[1]) for k, v in VARIABLES.items()})


class ContentTests(unittest.TestCase):
    def test_valid_customer_uses_archive_and_deduplicates(self):
        f = fixtures()
        f[1]['ToRecipientsJson'] = addresses(' CLIENT@example.test ', 'client@example.test')
        f[1]['CcRecipientsJson'] = addresses('client@example.test', 'copy@example.test')
        response, results = execute(f)
        self.assertEqual(response['statusCode'], 200, results)
        self.assertEqual(response['body']['to'], [{'emailAddress': {'address': 'client@example.test'}}])
        self.assertEqual(response['body']['cc'], [{'emailAddress': {'address': 'copy@example.test'}}])
        self.assertEqual(response['body']['body'], '<p>Support</p>')
        self.assertEqual(results['Get_body_content']['request']['parameters']['path'], f[7].removeprefix('/sites/ho-tro-ky-thuat') + '/body.html')
        self.assertIs(results['Get_body_content']['request']['parameters']['inferContentType'], False)

    def test_vendor_uses_approved_recipients_and_reply(self):
        f = fixtures('Vendor')
        f[1]['ReplyToJson'] = addresses('REPLY@vendor.test')
        response, results = execute(f)
        self.assertEqual(response['statusCode'], 200, results)
        self.assertEqual(response['body']['reply'][0]['emailAddress']['address'], 'reply@vendor.test')
        self.assertEqual(results['Get_project_vendor_if_needed']['status'], 'Succeeded')
        self.assertNotIn('Get_project_vendor', results)

    def test_ticket_vendor_mismatch_stops(self):
        f = fixtures('Vendor')
        f[3]['VendorId']['Id'] = 99
        response, results = execute(f)
        self.assertEqual(response['statusCode'], 400)
        self.assertNotIn('Get_body_content', results)

    def test_customer_cannot_send_to_vendor_catalog(self):
        f = fixtures()
        f[1]['CcRecipientsJson'] = addresses('engineer@vendor.test')
        response, results = execute(f)
        self.assertEqual(response['body']['safeErrorCode'], 'TKT_COMM_RECIPIENT_INVALID')
        self.assertNotIn('Get_body_content', results)

    def test_vendor_rejects_unapproved_and_customer_recipients(self):
        for address in ['stranger@vendor.test', 'client@example.test', 'engineer @vendor.test', 'a@b', 'a\u2009@b.test']:
            with self.subTest(address=address):
                f = fixtures('Vendor')
                f[1]['ToRecipientsJson'] = addresses(address)
                response, results = execute(f)
                self.assertEqual(response['statusCode'], 400, results)
                self.assertNotIn('Get_body_content', results)

    def test_missing_or_malformed_stored_recipients_never_complete(self):
        for value in ['[]', ' ', '["client@example.test"]', '[{"address":"client@example.test"}]']:
            with self.subTest(value=value):
                f = fixtures()
                f[1]['ToRecipientsJson'] = value
                response, results = execute(f)
                self.assertNotEqual(response and response['statusCode'], 200)
                self.assertNotEqual(results.get('Get_body_content', {}).get('status'), 'Succeeded')

    def test_modified_archive_url_never_fetched(self):
        for url in ['https://evil.test/body.html', '/sites/ho-tro-ky-thuat/TSS_TicketCommunicationArchive/other/body.html',
            '{path}/../body.html', '{path}/body.html?x=1', '{path}/%2562ody.html']:
            with self.subTest(url=url):
                f = fixtures()
                f[1]['BodyContentUrl']['Url'] = url.format(path=f[7])
                response, results = execute(f)
                self.assertEqual(response['statusCode'], 400, results)
                self.assertNotIn('Get_body_content', results)

    def test_same_site_absolute_archive_url(self):
        f = fixtures()
        f[1]['BodyContentUrl']['Url'] = 'https://ctinhn.sharepoint.com' + f[7] + '/body.html'
        self.assertEqual(execute(f)[0]['statusCode'], 200)

    def test_attachment_path_and_metadata_must_match(self):
        for size, url_suffix, expected in [(4, '/attachments/att-1-log.txt', 200), (3, '/attachments/att-1-log.txt', 400), (4, '/attachments/other.txt', 400)]:
            with self.subTest(size=size, url_suffix=url_suffix):
                f = fixtures()
                f[1]['AttachmentsJson'] = json.dumps([{'attachmentKey': 'att-1', 'fileName': 'log.txt', 'size': size,
                    'url': f[7] + url_suffix, 'archiveStatus': 'Succeeded'}])
                response, results = execute(f)
                self.assertEqual(response['statusCode'], expected, results)
                if expected == 200:
                    self.assertEqual(response['body']['attachments'][0]['size'], 4)

    def test_missing_file_and_over_limit_attachment_fail_closed(self):
        for missing in [True, False]:
            f = fixtures()
            f[1]['AttachmentsJson'] = json.dumps([{'attachmentKey': 'att-1', 'fileName': 'log.txt', 'size': 4 if missing else 20971521,
                'url': f[7] + '/attachments/att-1-log.txt', 'archiveStatus': 'Succeeded'}])
            if missing:
                f[6]['Get_attachment_metadata'] = {'statusCode': 404}
            response, _ = execute(f)
            self.assertNotEqual(response and response['statusCode'], 200)

    def test_untrusted_pagination_url_not_followed(self):
        f = fixtures()
        f[6]['Get_profile_page']['body']['d']['__next'] = 'https://evil.test/page'
        response, results = execute(f)
        self.assertEqual(response['statusCode'], 400, results)
        self.assertNotIn('Get_body_content', results)

    def test_sanitizer_preserves_source_policy(self):
        cases = {' folder\\a##%%b...txt ': 'a-b.txt', 'a--b.txt': 'a--b.txt', '': 'attachment', '..': '.', 'x' * 121: 'x' * 120, 'a#-#b': 'a---b'}
        for source, expected in cases.items():
            graph = branch(*sanitize_actions('Test', 'triggerBody()?[\'name\']').items(),
                ('Result', {'type': 'Response', 'inputs': {'statusCode': 200, 'body': "@outputs('Test_safe')"}}))
            response, results = run_graph(graph, {'name': source}, {}, variables={'Sanitized': '', 'SanitizeBad': False, 'SanitizeDot': False})
            self.assertEqual(response['body'], expected, results)


if __name__ == '__main__':
    unittest.main()
