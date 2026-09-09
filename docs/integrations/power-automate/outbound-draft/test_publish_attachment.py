"""Regression for the cloud designer rejecting a literal @odata.type key."""
import base64
import json
from pathlib import Path
import tempfile
import unittest
from zipfile import ZipFile

from build_package import WORKFLOW_FILE
from build_oauth_package import build_oauth_package
from dispatch_provider import attachment_actions
from oauth_authorization import OAUTH_VERSION
from test_dispatch_integration import walk
from test_wdl_runtime import Ctx, eval_wdl, Parser, lex
from test_secure_data import without_secure_data


class PublishAttachmentTests(unittest.TestCase):
    def test_payload_is_an_expression_and_preserves_graph_fields_and_bytes(self):
        actions = {name: action for name, action, _ in walk({'Upload_attachments': attachment_actions()})}
        expression = actions['Small_attachment_payload']['inputs']
        self.assertIsInstance(expression, str)
        self.assertTrue(expression.startswith('@'))
        for file_name, content in [('note.txt', b''), ('Tên \'"\\file\n.txt', bytes(range(256)))]:
            encoded = base64.b64encode(content).decode()
            ctx = Ctx({}, {'Get_attachment_content': {'body': {'$content': encoded}}})
            ctx.items['Upload_attachments'] = {'fileName': file_name, 'contentType': 'application/octet-stream'}
            payload = eval_wdl(expression[1:], ctx)
            self.assertEqual(payload, {'@odata.type': '#microsoft.graph.fileAttachment',
                'name': file_name, 'contentType': 'application/octet-stream', 'contentBytes': encoded})
            self.assertEqual(base64.b64decode(payload['contentBytes']), content)

    def test_package_only_changes_payload_inputs_and_version_from_zip_four(self):
        with ZipFile(Path.home() / 'Downloads/CTINTSSCommunicationDraft_1_0_0_4.zip') as z:
            expected = json.loads(z.read(WORKFLOW_FILE))
        expected['properties']['definition']['contentVersion'] = OAUTH_VERSION
        with tempfile.TemporaryDirectory(prefix='tss-publish-attachment-') as tmp:
            root = Path(tmp)
            build_oauth_package(Path.home() / 'Downloads/CTINTSSCommunicationDraft_1_0_0_2.zip', root / 'pilot.zip', root)
            actual = json.loads((root / 'definition.json').read_text(encoding='utf-8'))
        actual_payload = next(a for n, a, _ in walk(actual['properties']['definition']['actions']) if n == 'Small_attachment_payload')
        expected_payload = next(a for n, a, _ in walk(expected['properties']['definition']['actions']) if n == 'Small_attachment_payload')
        self.assertIsInstance(actual_payload['inputs'], str)
        expected_payload['inputs'] = actual_payload['inputs']
        self.assertEqual(without_secure_data(actual), without_secure_data(expected))
        # Audit the emitted expression subset, including keys skipped by eval_deep.
        def check_inputs(value):
            if isinstance(value, dict):
                for key, item in value.items():
                    self.assertFalse(key.startswith('@'), key)
                    check_inputs(item)
            elif isinstance(value, list):
                for item in value: check_inputs(item)
            elif isinstance(value, str) and value.startswith('@'):
                parser = Parser(lex(value[1:]))
                parser.parse()
                self.assertEqual(parser.pos, len(parser.tokens), value)
        for _, action, _ in walk(actual['properties']['definition']['actions']):
            check_inputs(action.get('inputs', {}))


if __name__ == '__main__': unittest.main()
