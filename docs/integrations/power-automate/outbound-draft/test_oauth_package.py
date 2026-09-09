import copy
import json
from pathlib import Path
import tempfile
import unittest
from zipfile import ZipFile

from build_package import HERE, WORKFLOW_FILE, branch
from build_oauth_package import build_oauth_package
from oauth_authorization import OAUTH_VERSION, PILOT_OID
from test_dispatch_integration import walk
from validate_package import validate
from test_wdl_runtime import run_graph
from test_secure_data import without_secure_data


class OAuthPackageTests(unittest.TestCase):
    def test_publish_fix_preserves_six_empty_string_resets(self):
        with ZipFile(Path.home() / 'Downloads/CTINTSSCommunicationDraft_1_0_0_3.zip') as z:
            expected = json.loads(z.read(WORKFLOW_FILE))
        expected['properties']['definition']['contentVersion'] = OAUTH_VERSION
        resets = {}
        for name, action, _ in walk(expected['properties']['definition']['actions']):
            if action['type'] == 'SetVariable' and action['inputs'].get('value') == '':
                action['inputs']['value'] = "@string('')"
                resets[name] = action
        self.assertEqual(set(resets), {'Stop_profile_paging', 'Ticket_path_reset', 'Thread_path_reset',
            'Message_path_reset', 'Attachment_key_reset', 'Attachment_name_reset'})
        with tempfile.TemporaryDirectory(prefix='tss-oauth-publish-') as tmp:
            root = Path(tmp)
            build_oauth_package(Path.home() / 'Downloads/CTINTSSCommunicationDraft_1_0_0_2.zip', root / 'pilot.zip', root)
            actual = json.loads((root / 'definition.json').read_text(encoding='utf-8'))
            actual_actions = {name: action for name, action, _ in walk(actual['properties']['definition']['actions'])}
            for name, action in resets.items():
                self.assertEqual(without_secure_data(actual_actions[name]), without_secure_data(action))
        for name, action in resets.items():
            variable_name = action['inputs']['name']
            graph = branch(('Reset', copy.deepcopy(action)), ('Result', {'type': 'Response', 'inputs': {
                'statusCode': 200, 'body': "@variables('" + variable_name + "')"}}))
            response, results = run_graph(graph, {}, {}, variables={variable_name: 'previous-value'})
            self.assertEqual(response['body'], '', (name, results))

    def test_validator_rejects_missing_or_blank_set_variable_value(self):
        for bad_value in ['', None, 'missing']:
            with self.subTest(value=bad_value), tempfile.TemporaryDirectory(prefix='tss-oauth-publish-') as tmp:
                root = Path(tmp)
                output = root / 'pilot.zip'
                build_oauth_package(Path.home() / 'Downloads/CTINTSSCommunicationDraft_1_0_0_2.zip', output, root)
                with ZipFile(output) as z: files = {name: z.read(name) for name in z.namelist()}
                document = json.loads(files[WORKFLOW_FILE])
                action = next(action for name, action, _ in walk(document['properties']['definition']['actions']) if name == 'Stop_profile_paging')
                if bad_value == 'missing': action['inputs'].pop('value')
                else: action['inputs']['value'] = bad_value
                files[WORKFLOW_FILE] = json.dumps(document).encode()
                (root / 'definition.json').write_bytes(files[WORKFLOW_FILE])
                with ZipFile(output, 'w') as z:
                    for name, value in files.items(): z.writestr(name, value)
                with self.assertRaisesRegex(ValueError, 'Set variable requires Value: Stop_profile_paging'):
                    validate(output, version=OAUTH_VERSION, definition_path=root / 'definition.json', oauth_pilot=True)

    def test_pilot_package_passes_full_validator_and_preserves_provider_actions(self):
        template_path = Path.home() / 'Downloads/CTINTSSCommunicationDraft_1_0_0_2.zip'
        before = template_path.read_bytes()
        with tempfile.TemporaryDirectory(prefix='tss-oauth-package-') as tmp:
            root = Path(tmp)
            output = root / 'pilot.zip'
            info = build_oauth_package(template_path, output, root)
            report = validate(output, version=OAUTH_VERSION, definition_path=root / 'definition.json', oauth_pilot=True)
            self.assertEqual(report['result'], 'PASS')
            self.assertLessEqual(report['actionCount'], 500)
            with ZipFile(output) as z:
                definition = json.loads(z.read(WORKFLOW_FILE))['properties']['definition']
            trigger = definition['triggers']['manual']
            self.assertEqual(trigger['inputs']['triggerAuthenticationType'], 'User')
            self.assertEqual(trigger['inputs']['triggerAllowedUsers'], PILOT_OID)
            self.assertEqual(trigger['runtimeConfiguration']['secureData']['properties'], ['inputs', 'outputs'])
            original = json.loads((HERE / 'definition.json').read_text(encoding='utf-8'))['properties']['definition']['actions']
            old_actions = {name: action for name, action, _ in walk(original)}
            new_actions = {name: action for name, action, _ in walk(definition['actions'])}
            for name in ['Claim_outbox', 'Create_graph_draft', 'Send_graph_draft', 'Reconcile_delivery', 'Mark_message_sent']:
                self.assertEqual(without_secure_data(new_actions[name]), without_secure_data(old_actions[name]), name)
            self.assertFalse(info['importedIntoTenant'])
            self.assertFalse(info['runtimeTested'])
        self.assertEqual(before, template_path.read_bytes())

    def test_validator_rejects_broadened_pilot_users(self):
        template_path = Path.home() / 'Downloads/CTINTSSCommunicationDraft_1_0_0_2.zip'
        with tempfile.TemporaryDirectory(prefix='tss-oauth-package-') as tmp:
            root = Path(tmp)
            output = root / 'pilot.zip'
            build_oauth_package(template_path, output, root)
            with ZipFile(output) as z: files = {name: z.read(name) for name in z.namelist()}
            document = json.loads(files[WORKFLOW_FILE])
            document['properties']['definition']['triggers']['manual']['inputs']['triggerAllowedUsers'] = ''
            files[WORKFLOW_FILE] = json.dumps(document).encode()
            (root / 'definition.json').write_bytes(files[WORKFLOW_FILE])
            with ZipFile(output, 'w') as z:
                for name, value in files.items(): z.writestr(name, value)
            with self.assertRaisesRegex(ValueError, 'Pinned pilot'):
                validate(output, version=OAUTH_VERSION, definition_path=root / 'definition.json', oauth_pilot=True)


if __name__ == '__main__': unittest.main()
