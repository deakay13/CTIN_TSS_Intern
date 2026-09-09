"""Tenant regression: variable operations cannot carry secureData metadata."""
import copy
import json
from pathlib import Path
import tempfile
import unittest
from zipfile import ZipFile

from build_package import WORKFLOW_FILE
from build_oauth_package import build_oauth_package
from dispatch_common import secure
from oauth_authorization import OAUTH_VERSION
from test_dispatch_integration import walk
from validate_package import validate


def without_secure_data(document):
    result = copy.deepcopy(document)
    def strip(value):
        if isinstance(value, dict):
            runtime = value.get('runtimeConfiguration')
            if isinstance(runtime, dict):
                runtime.pop('secureData', None)
                if not runtime: value.pop('runtimeConfiguration')
            for child in value.values(): strip(child)
        elif isinstance(value, list):
            for child in value: strip(child)
    strip(result)
    return result


class SecureDataTests(unittest.TestCase):
    def test_variable_actions_have_no_secure_data(self):
        for kind in ['SetVariable', 'InitializeVariable', 'AppendToArrayVariable',
                     'AppendToStringVariable', 'IncrementVariable', 'DecrementVariable']:
            with self.subTest(kind=kind):
                action = secure({'type': kind, 'inputs': {'name': 'Example', 'value': 1}})
                self.assertNotIn('secureData', action.get('runtimeConfiguration', {}))

    def test_supported_security_preserves_other_runtime_settings(self):
        for kind in ['Compose', 'ParseJson', 'Response', 'Http', 'OpenApiConnection', 'Request', 'Query']:
            with self.subTest(kind=kind):
                action = secure({'type': kind, 'runtimeConfiguration': {'exampleSetting': True}})
                expected = ['inputs'] if kind in ['Compose', 'ParseJson', 'Response'] else ['inputs', 'outputs']
                self.assertEqual(action['runtimeConfiguration']['secureData']['properties'], expected)
                self.assertTrue(action['runtimeConfiguration']['exampleSetting'])

    def test_zip_six_only_corrects_security_and_version(self):
        with ZipFile(Path.home() / 'Downloads/CTINTSSCommunicationDraft_1_0_0_5.zip') as z:
            old = json.loads(z.read(WORKFLOW_FILE))
        old['properties']['definition']['contentVersion'] = OAUTH_VERSION
        with tempfile.TemporaryDirectory(prefix='tss-secure-data-') as tmp:
            root = Path(tmp)
            output = root / 'pilot.zip'
            build_oauth_package(Path.home() / 'Downloads/CTINTSSCommunicationDraft_1_0_0_2.zip', output, root)
            actual = json.loads((root / 'definition.json').read_text(encoding='utf-8'))
            self.assertEqual(without_secure_data(actual), without_secure_data(old))
            changes = 0
            old_actions = {n: a for n, a, _ in walk(old['properties']['definition']['actions'])}
            for name, action, _ in walk(actual['properties']['definition']['actions']):
                data = action.get('runtimeConfiguration', {}).get('secureData')
                previous = old_actions[name].get('runtimeConfiguration', {}).get('secureData')
                if data != previous: changes += 1
                if previous is None:
                    self.assertIsNone(data)
                elif action['type'] in ['Compose', 'ParseJson']:
                    self.assertEqual(data, {'properties': ['inputs']})
                elif action['type'] in ['Http', 'OpenApiConnection', 'Query']:
                    self.assertEqual(data, {'properties': ['inputs', 'outputs']})
                else:
                    self.assertIsNone(data)
            self.assertEqual(changes, 146)
            # A single unsupported action must be diagnosed before graph comparison.
            with ZipFile(output) as z: files = {n: z.read(n) for n in z.namelist()}
            actual['properties']['definition']['actions']['Load_existing_provider_id']['runtimeConfiguration'] = {
                'secureData': {'properties': ['inputs', 'outputs']}}
            files[WORKFLOW_FILE] = json.dumps(actual).encode()
            (root / 'definition.json').write_bytes(files[WORKFLOW_FILE])
            with ZipFile(output, 'w') as z:
                for n, value in files.items(): z.writestr(n, value)
            with self.assertRaisesRegex(ValueError, 'Unsupported secureData: Load_existing_provider_id'):
                validate(output, version=OAUTH_VERSION, definition_path=root / 'definition.json', oauth_pilot=True)
