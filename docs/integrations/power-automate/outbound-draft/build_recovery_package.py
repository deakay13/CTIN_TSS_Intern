"""Create a separate inactive OAuth pilot; never update/delete the blocked flow.

Only solution, workflow and connection-reference identities differ from the
validated canonical pilot. No network calls, import or activation are performed.
"""
import argparse
import hashlib
import json
from pathlib import Path
import tempfile
import uuid
import xml.etree.ElementTree as ET
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from build_package import HERE, FLOW_ID, SOLUTION_NAME, DISPLAY_NAME, WORKFLOW_FILE, CONNECTION, OUTLOOK_CONNECTION
from build_oauth_package import build_oauth_package
from oauth_authorization import OAUTH_VERSION
from validate_package import validate

RECOVERY_SOLUTION = 'CTINTSSCommunicationOAuthPilot'
RECOVERY_DISPLAY = 'TSS Communication - Outbound - OAuth Pilot'
RECOVERY_FLOW_ID = str(uuid.uuid5(uuid.NAMESPACE_URL, 'https://ctin.vn/flows/tss-communication-outbound-oauth-pilot'))
RECOVERY_FILE = f'Workflows/TSSCommunicationOutboundOAuthPilot-{RECOVERY_FLOW_ID.upper()}.json'
RECOVERY_CONNECTIONS = {
    CONNECTION: 'ctin_TSSCommunicationOAuthPilotSharePoint',
    OUTLOOK_CONNECTION: 'ctin_TSSCommunicationOAuthPilotOutlook',
}


def build_recovery_package(template, output, artifact_dir):
    template, output, artifact_dir = Path(template), Path(output), Path(artifact_dir)
    if output.exists() or template.resolve() == output.resolve():
        raise ValueError('Recovery output must be a new file; existing ZIPs are preserved.')
    with tempfile.TemporaryDirectory(prefix='tss-oauth-recovery-') as tmp:
        root = Path(tmp)
        canonical = root / 'canonical.zip'
        build_oauth_package(template, canonical, root)
        report = validate(canonical, version=OAUTH_VERSION, definition_path=root / 'definition.json', oauth_pilot=True)
        with ZipFile(canonical) as z: before = {n: z.read(n) for n in z.namelist()}
        files = dict(before)
        manifest = ET.fromstring(files['solution.xml'])
        manifest.find('./SolutionManifest/UniqueName').text = RECOVERY_SOLUTION
        for name in manifest.findall('./SolutionManifest/LocalizedNames/LocalizedName'):
            name.set('description', 'CTIN TSS Communication OAuth Pilot')
        manifest.find('./SolutionManifest/RootComponents/RootComponent').set('id', '{' + RECOVERY_FLOW_ID + '}')
        custom = ET.fromstring(files['customizations.xml'])
        flow = custom.find('./Workflows/Workflow')
        flow.set('WorkflowId', '{' + RECOVERY_FLOW_ID + '}')
        flow.set('Name', RECOVERY_DISPLAY)
        flow.find('JsonFileName').text = '/' + RECOVERY_FILE
        for name in flow.findall('./LocalizedNames/LocalizedName'):
            name.set('description', RECOVERY_DISPLAY)
        for reference in custom.findall('./connectionreferences/connectionreference'):
            reference.set('connectionreferencelogicalname', RECOVERY_CONNECTIONS[reference.get('connectionreferencelogicalname')])
            display = reference.find('connectionreferencedisplayname')
            display.text = display.text.replace('Communication Draft', 'Communication OAuth Pilot')
        document = json.loads(files.pop(WORKFLOW_FILE))
        for reference in document['properties']['connectionReferences'].values():
            connection = reference['connection']
            connection['connectionReferenceLogicalName'] = RECOVERY_CONNECTIONS[connection['connectionReferenceLogicalName']]
        files['solution.xml'] = ET.tostring(manifest, encoding='utf-8', xml_declaration=True)
        files['customizations.xml'] = ET.tostring(custom, encoding='utf-8', xml_declaration=True)
        files[RECOVERY_FILE] = (json.dumps(document, ensure_ascii=False, indent=2) + '\n').encode()

        # Check isolated identities and exact semantic equality after reversing
        # only the reviewed identity fields. Runtime definition is byte-independent.
        assert RECOVERY_FLOW_ID != FLOW_ID and RECOVERY_SOLUTION != SOLUTION_NAME
        assert set(RECOVERY_CONNECTIONS.values()).isdisjoint(RECOVERY_CONNECTIONS)
        assert flow.findtext('StateCode') == '0' and flow.findtext('StatusCode') == '1'
        assert WORKFLOW_FILE not in files and len(files) == 4
        assert FLOW_ID.lower() not in b''.join(files.values()).decode().lower()
        original_document = json.loads(before[WORKFLOW_FILE])
        assert document['properties']['definition'] == original_document['properties']['definition']
        reverse_refs = {v: k for k, v in RECOVERY_CONNECTIONS.items()}
        recovered_doc = json.loads(files[RECOVERY_FILE])
        for reference in recovered_doc['properties']['connectionReferences'].values():
            connection = reference['connection']
            connection['connectionReferenceLogicalName'] = reverse_refs[connection['connectionReferenceLogicalName']]
        assert recovered_doc == original_document
        original_manifest = ET.fromstring(before['solution.xml'])
        restored_manifest = ET.fromstring(files['solution.xml'])
        restored_manifest.find('./SolutionManifest/UniqueName').text = SOLUTION_NAME
        for name, old in zip(restored_manifest.findall('./SolutionManifest/LocalizedNames/LocalizedName'),
                             original_manifest.findall('./SolutionManifest/LocalizedNames/LocalizedName')):
            name.set('description', old.get('description'))
        restored_manifest.find('./SolutionManifest/RootComponents/RootComponent').set('id', '{' + FLOW_ID + '}')
        assert ET.tostring(restored_manifest) == ET.tostring(original_manifest)
        restored_custom = ET.fromstring(files['customizations.xml'])
        restored_flow = restored_custom.find('./Workflows/Workflow')
        restored_flow.set('WorkflowId', '{' + FLOW_ID + '}')
        restored_flow.set('Name', DISPLAY_NAME)
        restored_flow.find('JsonFileName').text = '/' + WORKFLOW_FILE
        for name in restored_flow.findall('./LocalizedNames/LocalizedName'): name.set('description', DISPLAY_NAME)
        for reference in restored_custom.findall('./connectionreferences/connectionreference'):
            reference.set('connectionreferencelogicalname', reverse_refs[reference.get('connectionreferencelogicalname')])
            display = reference.find('connectionreferencedisplayname')
            display.text = display.text.replace('Communication OAuth Pilot', 'Communication Draft')
        assert ET.tostring(restored_custom) == ET.tostring(ET.fromstring(before['customizations.xml']))
        output.parent.mkdir(parents=True, exist_ok=True)
        with ZipFile(output, 'x', compression=ZIP_DEFLATED) as z:
            for name, data in files.items():
                info = ZipInfo(name, date_time=(2026, 9, 8, 0, 0, 0))
                info.compress_type = ZIP_DEFLATED
                z.writestr(info, data)
        with ZipFile(output) as z:
            assert z.testzip() is None
            assert {n: z.read(n) for n in z.namelist()} == files
        artifact_dir.mkdir(parents=True, exist_ok=True)
        (artifact_dir / 'definition.json').write_bytes(files[RECOVERY_FILE])
        result = {'package': str(output), 'version': OAUTH_VERSION, 'solution': RECOVERY_SOLUTION,
            'flowName': RECOVERY_DISPLAY, 'flowId': RECOVERY_FLOW_ID, 'state': 'Off',
            'newConnectionReferences': list(RECOVERY_CONNECTIONS.values()),
            'canonicalChecksPassed': report['checksPassed'], 'actionCount': report['actionCount'],
            'maxActionDepth': report['maxActionDepth'], 'identityRoundTrip': 'PASS',
            'runtimeDefinitionUnchanged': True, 'packageSha256': hashlib.sha256(output.read_bytes()).hexdigest(),
            'importedIntoTenant': False, 'runtimeTested': False,
            'reason': 'Existing Draft workflow import is blocked by ActiveUnpublished. This creates separate components.'}
        (artifact_dir / 'package-info.json').write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--template', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    print(json.dumps(build_recovery_package(args.template, args.output, HERE / 'oauth-recovery'), ensure_ascii=False, indent=2))
