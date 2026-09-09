import json
from pathlib import Path
import tempfile
import unittest
from zipfile import ZipFile
import xml.etree.ElementTree as ET

from build_recovery_package import build_recovery_package, RECOVERY_FILE, RECOVERY_FLOW_ID, RECOVERY_SOLUTION, RECOVERY_CONNECTIONS
from oauth_authorization import PILOT_OID


class RecoveryPackageTests(unittest.TestCase):
    def test_separate_components_keep_oauth_definition_off_and_source_untouched(self):
        template = Path.home() / 'Downloads/CTINTSSCommunicationDraft_1_0_0_2.zip'
        before = template.read_bytes()
        with tempfile.TemporaryDirectory(prefix='tss-recovery-test-') as tmp:
            root = Path(tmp)
            output = root / 'recovery.zip'
            report = build_recovery_package(template, output, root)
            self.assertEqual(report['identityRoundTrip'], 'PASS')
            self.assertTrue(report['runtimeDefinitionUnchanged'])
            self.assertFalse(report['importedIntoTenant'])
            self.assertEqual(report['actionCount'], 431)
            with ZipFile(output) as z:
                solution = ET.fromstring(z.read('solution.xml'))
                custom = ET.fromstring(z.read('customizations.xml'))
                props = json.loads(z.read(RECOVERY_FILE))['properties']
            self.assertEqual(solution.findtext('./SolutionManifest/UniqueName'), RECOVERY_SOLUTION)
            self.assertEqual(custom.find('./Workflows/Workflow').get('WorkflowId'), '{' + RECOVERY_FLOW_ID + '}')
            self.assertEqual(custom.findtext('./Workflows/Workflow/StateCode'), '0')
            trigger = props['definition']['triggers']['manual']['inputs']
            self.assertEqual(trigger['triggerAuthenticationType'], 'User')
            self.assertEqual(trigger['triggerAllowedUsers'], PILOT_OID)
            self.assertEqual({r['connection']['connectionReferenceLogicalName'] for r in props['connectionReferences'].values()},
                             set(RECOVERY_CONNECTIONS.values()))
            # A second invocation must not overwrite a file the user may import.
            output_before = output.read_bytes()
            with self.assertRaisesRegex(ValueError, 'new file'):
                build_recovery_package(template, output, root)
            self.assertEqual(output.read_bytes(), output_before)
        self.assertEqual(template.read_bytes(), before)
