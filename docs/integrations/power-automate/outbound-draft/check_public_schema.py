"""Optional supplementary check with the installed jsonschema package.

The public Logic Apps schema omits Power Automate OpenApiConnection and uses
older casing for several enum values. Report those limitations explicitly.
"""
import copy
import hashlib
import json
import urllib.request
from pathlib import Path
import tempfile

import jsonschema
from build_package import HERE

URL = 'https://schema.management.azure.com/providers/Microsoft.Logic/schemas/2016-06-01/workflowdefinition.json'


def check():
    cache = Path(tempfile.gettempdir()) / 'ctin-tss-logic-apps-public-schema.json'
    if not cache.exists():
        with urllib.request.urlopen(URL, timeout=20) as response:
            cache.write_bytes(response.read(2 * 1024 * 1024))
    schema = json.loads(cache.read_text(encoding='utf-8-sig'))
    definition = json.loads((HERE / 'definition.json').read_text(encoding='utf-8'))['properties']['definition']
    validator = jsonschema.Draft4Validator(schema)
    original_errors = list(validator.iter_errors(definition))
    core = copy.deepcopy(definition)
    excluded = []
    normalized = []
    def visit(group):
        for name, action in group.items():
            if action['type'] == 'OpenApiConnection':
                excluded.append(name)
                group[name] = {'type': 'Compose', 'inputs': 'Connector checked separately', 'runAfter': action.get('runAfter', {})}
                continue
            if action['type'] == 'InitializeVariable':
                for variable in action['inputs']['variables']:
                    value = variable['type']
                    if value != value.capitalize():
                        variable['type'] = value.capitalize()
                        normalized.append(name + '.variableType')
            retry = action.get('inputs', {}).get('retryPolicy') if isinstance(action.get('inputs'), dict) else None
            if retry and retry['type'] == 'none':
                retry['type'] = 'None'
                normalized.append(name + '.retryPolicy')
            for child in [action.get('actions', {}), action.get('else', {}).get('actions', {}), action.get('default', {}).get('actions', {})]: visit(child)
            for case in action.get('cases', {}).values(): visit(case['actions'])
    visit(core['actions'])
    errors = list(validator.iter_errors(core))
    report = {'publicSchemaSource': URL, 'schemaSha256': hashlib.sha256(cache.read_bytes()).hexdigest(),
        'definitionSha256': hashlib.sha256((HERE / 'definition.json').read_bytes()).hexdigest(),
        'fullDefinitionAcceptedByGenericSchema': not original_errors,
        'limitation': 'Supplementary Logic Apps core check only. Power Automate connector nodes replaced by Compose; enum casing normalized in the check copy only. Not Microsoft import validation.',
        'excludedConnectorActions': excluded, 'checkOnlyCaseNormalizations': normalized,
        'coreOnlyErrors': [{'path': list(e.absolute_path), 'validator': e.validator} for e in errors], 'tenantImport': 'NOT TESTED'}
    (HERE / 'public-schema-check.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({'excludedConnectorCount': len(excluded), 'normalizations': len(normalized), 'coreOnlyErrors': report['coreOnlyErrors']}, ensure_ascii=False))
    if errors: raise SystemExit(1)


if __name__ == '__main__': check()
