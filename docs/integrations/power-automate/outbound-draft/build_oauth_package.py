"""Build a local, inactive single-user OAuth pilot from the existing draft ZIP."""
import argparse
import hashlib
import json
from pathlib import Path
import xml.etree.ElementTree as ET
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from build_package import HERE, FLOW_ID, SOLUTION_NAME, WORKFLOW_FILE, SCHEMA_FILE, build_definition
from oauth_authorization import OAUTH_VERSION, PILOT_EMAIL, PILOT_OID, apply_oauth_authorization

ARTIFACTS = HERE / 'oauth-pilot'


def build_oauth_package(template_path, output, artifact_dir=ARTIFACTS):
    template_path, output, artifact_dir = Path(template_path), Path(output), Path(artifact_dir)
    if template_path.resolve() == output.resolve():
        raise ValueError('Output must not overwrite the source ZIP.')
    with ZipFile(template_path) as source:
        files = {name: source.read(name) for name in source.namelist()}
    if set(files) != {'solution.xml', 'customizations.xml', '[Content_Types].xml', WORKFLOW_FILE}:
        raise ValueError('Use the existing CommunicationDraft solution ZIP as template.')
    manifest = ET.fromstring(files['solution.xml'])
    custom = ET.fromstring(files['customizations.xml'])
    if manifest.findtext('./SolutionManifest/UniqueName') != SOLUTION_NAME:
        raise ValueError('Unexpected solution identity.')
    flow = custom.find('./Workflows/Workflow')
    if flow.get('WorkflowId').strip('{}').lower() != FLOW_ID:
        raise ValueError('Unexpected workflow identity.')
    document = apply_oauth_authorization(build_definition(json.loads(files[WORKFLOW_FILE])))
    manifest.find('./SolutionManifest/Version').text = OAUTH_VERSION
    for description in manifest.findall('./SolutionManifest/Descriptions/Description'):
        description.set('description', 'OAuth pilot for minhnv with current ticket permissions; import Off.')
    flow.find('StateCode').text = '0'
    flow.find('StatusCode').text = '1'
    files['solution.xml'] = ET.tostring(manifest, encoding='utf-8', xml_declaration=True)
    files['customizations.xml'] = ET.tostring(custom, encoding='utf-8', xml_declaration=True)
    files[WORKFLOW_FILE] = (json.dumps(document, ensure_ascii=False, indent=2) + '\n').encode('utf-8')
    output.parent.mkdir(parents=True, exist_ok=True)
    artifact_dir.mkdir(parents=True, exist_ok=True)
    with ZipFile(output, 'w', compression=ZIP_DEFLATED) as target:
        for name, content in files.items():
            info = ZipInfo(name, date_time=(2026, 9, 7, 0, 0, 0))
            info.compress_type = ZIP_DEFLATED
            target.writestr(info, content)
    (artifact_dir / 'definition.json').write_bytes(files[WORKFLOW_FILE])
    report = {'package': str(output), 'version': OAUTH_VERSION, 'solution': SOLUTION_NAME,
        'flowId': FLOW_ID, 'state': 'Off', 'authentication': 'Specific users in my tenant (User)',
        'pilotUser': {'objectId': PILOT_OID, 'email': PILOT_EMAIL},
        'sourceTemplateSha256': hashlib.sha256(template_path.read_bytes()).hexdigest(),
        'schemaSnapshotSha256': hashlib.sha256(SCHEMA_FILE.read_bytes()).hexdigest(),
        'packageSha256': hashlib.sha256(output.read_bytes()).hexdigest(),
        'importedIntoTenant': False, 'runtimeTested': False,
        'isolatedOAuthProbe': 'HTTP 200; fixed forged user headers did not change the minhnv identity',
        'stage': 'generated; offline validation required; real dispatch not tenant-tested'}
    (artifact_dir / 'package-info.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--template', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    info = build_oauth_package(args.template, args.output)
    from validate_package import validate
    report = validate(args.output, version=OAUTH_VERSION, definition_path=ARTIFACTS / 'definition.json', oauth_pilot=True)
    (ARTIFACTS / 'validation-report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    info['stage'] = 'offline validated; import Off for tenant verification; real dispatch not tenant-tested'
    info['validation'] = {key: report[key] for key in ['result', 'checksPassed', 'actionCount', 'maxActionDepth']}
    (ARTIFACTS / 'package-info.json').write_text(json.dumps(info, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(info, ensure_ascii=False, indent=2))
