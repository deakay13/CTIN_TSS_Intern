"""DEPRECATED (2026-09-30): do not build production/staging packages with this script.

The deployed flow's source of truth is the patched ZIP in Downloads
(TSS-IntakeEmailIngestion-{Production,Staging}-ToCc-Normalized-EmptyFix.zip). This generator
lacks the To/Cc normalization actions, so rebuilding from it would silently drop them.
Kept for reference and its offline tests only. Patch the ZIP instead.

Build an update package from the user's exported flow. No network/deployment.

Usage: python build_package.py --source ORIGINAL.zip --output NEW.zip
"""
import argparse
import copy
import hashlib
import json
import re
import sys
import zipfile
from pathlib import Path
from urllib.parse import urlsplit

from flow_actions import (chain, compose, setvar, append, condition, guard, http,
                          items, odata_eq, complete, loop)
from intake_history import new_or_reply_intake, intake_attachments
from ticket_history import build_ticket_history


def build_actions():
    initial = chain(
        Email_Key=compose("@toLower(trim(coalesce(triggerBody()?['internetMessageId'],triggerBody()?['id'],'')))"),
        Conversation_Id=compose("@trim(coalesce(triggerBody()?['conversationId'],''))"),
        Email_Subject=compose("@if(empty(trim(coalesce(triggerBody()?['subject'],''))),'(no subject)',take(triggerBody()?['subject'],255))"),
        Validate_Identity=guard("@and(not(empty(outputs('Email_Key'))),lessOrEquals(length(outputs('Email_Key')),255),not(empty(outputs('Conversation_Id'))),not(empty(triggerBody()?['id'])),not(empty(triggerBody()?['from'])))", 'INVALID_IDENTITY'),
        Invalid_Attachments={'type': 'Query', 'inputs': {
            'from': "@coalesce(triggerBody()?['attachments'],json('[]'))",
            'where': "@or(empty(item()?['name']),not(contains(createArray('pdf','txt','log','csv','png','jpg','jpeg','doc','docx','xls','xlsx','zip'),toLower(last(split(coalesce(item()?['name'],''),'.'))))),greater(int(coalesce(item()?['size'],20971521)),20971520),less(int(coalesce(item()?['size'],-1)),0),equals(item()?['contentBytes'],null))"}},
        Check_Attachments=guard("@equals(length(body('Invalid_Attachments')),0)", 'ATTACHMENT_POLICY'),
    )
    for name, kind, value in [('IntakeIds', 'array', []), ('TicketIds', 'array', []), ('InvalidParents', 'array', []),
                              ('IntakeId', 'integer', 0), ('TicketId', 'integer', 0), ('IsPrimary', 'boolean', False),
                              ('IntakeMessage', 'object', {}), ('Thread', 'object', {}), ('TicketMessage', 'object', {}),
                              ('ArchivedAttachments', 'array', [])]:
        initial['Init_' + name] = {'type': 'InitializeVariable', 'inputs': {'variables': [{'name': name, 'type': kind, 'value': value}]}}
    match_actions = chain(
        Read_Conversation_Messages=items('TSS_IntakeMessages', 'Id,IntakeId/Id,IsPrimary',
            odata_eq('ConversationId', "outputs('Conversation_Id')"), top=500, expand='IntakeId'),
        Check_Conversation_Complete=guard('@' + complete('Read_Conversation_Messages'), 'CONVERSATION_INCOMPLETE'),
        Collect_Parents=loop("@body('Read_Conversation_Messages')?['value']", {
            'Collect_Intake_Id': append('IntakeIds', "@int(coalesce(items('Collect_Parents')?['IntakeId']?['Id'],0))")}),
        Distinct_Intakes=compose("@union(variables('IntakeIds'),variables('IntakeIds'))"),
        Check_Parent_Ids=guard("@not(contains(outputs('Distinct_Intakes'),0))", 'MISSING_PARENT'),
        Read_Parents=loop("@outputs('Distinct_Intakes')", chain(
            Read_Parent=http('GET', "_api/web/lists/getByTitle('TSS_IntakeRequests')/items(@{items('Read_Parents')})?$select=Id,Status,ConfirmedTicketId/Id,MatchedTicketId/Id&$expand=ConfirmedTicketId,MatchedTicketId"),
            Collect_Confirmed=condition("@greater(int(coalesce(body('Read_Parent')?['ConfirmedTicketId']?['Id'],0)),0)", {
                'Add_Confirmed_Ticket': append('TicketIds', "@int(body('Read_Parent')?['ConfirmedTicketId']?['Id'])")}),
            Collect_Matched=condition("@greater(int(coalesce(body('Read_Parent')?['MatchedTicketId']?['Id'],0)),0)", {
                'Add_Matched_Ticket': append('TicketIds', "@int(body('Read_Parent')?['MatchedTicketId']?['Id'])")}),
            Flag_Broken_Conversion=condition("@and(contains(createArray('Confirmed','Routed'),body('Read_Parent')?['Status']),equals(int(coalesce(body('Read_Parent')?['ConfirmedTicketId']?['Id'],0)),0),equals(int(coalesce(body('Read_Parent')?['MatchedTicketId']?['Id'],0)),0))", {
                'Add_Invalid_Parent': append('InvalidParents', "@items('Read_Parents')")}),
        )),
        Read_Mapped_Threads=items('TSS_TicketCommunicationThreads', 'Id,TicketId/Id,Audience',
            odata_eq('ExternalConversationId', "outputs('Conversation_Id')"), top=100, expand='TicketId'),
        Check_Mapped_Threads_Complete=guard('@' + complete('Read_Mapped_Threads'), 'THREAD_MAP_INCOMPLETE'),
        Non_Customer_Mappings={'type': 'Query', 'inputs': {
            'from': "@body('Read_Mapped_Threads')?['value']", 'where': "@not(equals(item()?['Audience'],'Customer'))"}},
        Check_Customer_Mappings=guard("@empty(body('Non_Customer_Mappings'))", 'VENDOR_THREAD_REQUIRES_REVIEW'),
        Collect_Mapped_Tickets=loop("@body('Read_Mapped_Threads')?['value']", {
            'Add_Mapped_Ticket': append('TicketIds', "@int(coalesce(items('Collect_Mapped_Tickets')?['TicketId']?['Id'],0))")}),
        Distinct_Tickets=compose("@union(variables('TicketIds'),variables('TicketIds'))"),
        Check_Route=guard("@and(equals(length(variables('InvalidParents')),0),not(contains(outputs('Distinct_Tickets'),0)),lessOrEquals(length(outputs('Distinct_Tickets')),1),or(equals(length(outputs('Distinct_Tickets')),1),lessOrEquals(length(outputs('Distinct_Intakes')),1)))", 'AMBIGUOUS_ROUTE'),
        Route_To_Ticket=condition("@equals(length(outputs('Distinct_Tickets')),1)", chain(
            Use_Ticket=setvar('TicketId', "@first(outputs('Distinct_Tickets'))"),
            Ticket_History={'type': 'Scope', 'actions': build_ticket_history()},
        ), chain(
            Check_Unmatched_Reply=guard("@or(equals(length(outputs('Distinct_Intakes')),1),not(or(startsWith(toLower(trim(outputs('Email_Subject'))),'re:'),startsWith(toLower(trim(outputs('Email_Subject'))),'fw:'),startsWith(toLower(trim(outputs('Email_Subject'))),'fwd:'))))", 'UNMATCHED_REPLY'),
            Choose_Intake=condition("@equals(length(outputs('Distinct_Intakes')),1)", {
                'Use_Parent_Intake': setvar('IntakeId', "@first(outputs('Distinct_Intakes'))")}),
            Save_Intake_History={'type': 'Scope', 'actions': new_or_reply_intake()},
        )),
    )
    initial.update(chain(
        Find_Intake_Dedup=items('TSS_IntakeMessages', 'Id,IntakeId/Id', odata_eq('IdempotencyKey', "outputs('Email_Key')"), top=2, expand='IntakeId'),
        Check_Intake_Dedup=guard("@and(" + complete('Find_Intake_Dedup') + ",lessOrEquals(length(body('Find_Intake_Dedup')?['value']),1))", 'INTAKE_MESSAGE_AMBIGUOUS'),
        If_Existing_Intake_Message=condition("@equals(length(body('Find_Intake_Dedup')?['value']),1)", chain(
            Use_Saved_Intake_Message=setvar('IntakeMessage', "@first(body('Find_Intake_Dedup')?['value'])"),
            Use_Saved_Intake_Parent=setvar('IntakeId', "@int(variables('IntakeMessage')?['IntakeId']?['Id'])"),
        ), match_actions),
        Finish_Intake_Attachments=condition("@greater(variables('IntakeId'),0)", intake_attachments()),
    ))
    return chain(**initial)


def walk(actions):
    for name, action in actions.items():
        yield name, action
        yield from walk(action.get('actions', {}))
        yield from walk(action.get('else', {}).get('actions', {}))


def validate(definition):
    actions = list(walk(definition['actions']))
    names = [name for name, _ in actions]
    assert len(names) == len(set(names)), 'Duplicate action names'
    declared = {entry['name'] for _, a in actions if a['type'] == 'InitializeVariable' for entry in a['inputs']['variables']}
    for name, action in actions:
        for ref in action.get('runAfter', {}):
            assert ref in names, (name, 'missing runAfter', ref)
        raw = json.dumps(action.get('inputs', {})) + json.dumps(action.get('expression', '')) + json.dumps(action.get('foreach', ''))
        for ref in re.findall(r"(?:body|outputs|items)\('([^']+)'\)", raw):
            assert ref in names, (name, 'missing reference', ref)
        for ref in re.findall(r"variables\('([^']+)'\)", raw):
            assert ref in declared, (name, 'missing variable', ref)
        params = action.get('inputs', {}).get('parameters', {}) if isinstance(action.get('inputs'), dict) else {}
        uri = params.get('parameters/uri', '')
        if "getByTitle('TSS_Tickets')" in uri:
            assert params['parameters/method'] == 'GET', 'Ticket mutation forbidden'
        if action['type'] == 'OpenApiConnection':
            assert action['inputs']['host']['operationId'] not in ('SendEmailV2', 'DeleteItem', 'DeleteFile')
    return len(actions)


def source_environment(flow, manifest):
    datasets = {a.get('inputs', {}).get('parameters', {}).get('dataset')
                for _, a in walk(flow['properties']['definition']['actions'])
                if isinstance(a.get('inputs'), dict)} - {None}
    if len(datasets) != 1:
        raise ValueError('Expected exactly one literal SharePoint site in the source export')
    site = next(iter(datasets)).rstrip('/')
    if site not in ('https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat',
                    'https://ctinhn.sharepoint.com/sites/TestSite'):
        raise ValueError('Unverified target site: ' + site)
    resources = manifest['resources']
    outlook_api_ids = {key for key, resource in resources.items()
                       if resource.get('id', '').endswith('/shared_office365')}
    mailboxes = {resource.get('details', {}).get('displayName', '')
                for resource in resources.values()
                if resource['type'] == 'Microsoft.PowerApps/apis/connections'
                and outlook_api_ids.intersection(resource.get('dependsOn', []))}
    if len(mailboxes) != 1 or not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', next(iter(mailboxes))):
        raise ValueError('Cannot determine Outlook connection mailbox from export')
    connections = {}
    for name, reference in flow['properties']['connectionReferences'].items():
        api_id = reference['id']
        if api_id in connections:
            raise ValueError('Multiple connections for API: ' + api_id)
        connections[api_id] = name
    return site, next(iter(mailboxes)), connections


def retarget_actions(actions, site, mailbox, connections):
    """Retarget generated actions only; original trigger/resources stay byte-equivalent."""
    production_site = 'https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat'
    def replace(value):
        if isinstance(value, dict):
            return {key: replace(child) for key, child in value.items()}
        if isinstance(value, list):
            return [replace(child) for child in value]
        if isinstance(value, str):
            return value.replace(production_site, site).replace(
                '/sites/ho-tro-ky-thuat', urlsplit(site).path).replace('ctac@ctin.vn', mailbox)
        return value
    result = replace(actions)
    for _, action in walk(result):
        if action['type'] == 'OpenApiConnection':
            host = action['inputs']['host']
            host['connectionName'] = connections[host['apiId']]
    return result


def build(source, output):
    source, output = Path(source), Path(output)
    if source.resolve() == output.resolve():
        raise ValueError('Never overwrite the original export')
    with zipfile.ZipFile(source) as archive:
        entries = {name: archive.read(name) for name in archive.namelist()}
    definition_path = next(name for name in entries if name.endswith('/definition.json'))
    flow = json.loads(entries[definition_path])
    manifest = json.loads(entries['manifest.json'])
    site, mailbox, connections = source_environment(flow, manifest)
    original = copy.deepcopy(flow)
    definition = flow['properties']['definition']
    definition['actions'] = retarget_actions(build_actions(), site, mailbox, connections)
    assert definition['triggers'] == original['properties']['definition']['triggers']
    action_count = validate(definition)
    # Hide email content in run history. Routing checks remain visible.
    for _, action in walk(definition['actions']):
        if action['type'] in ('OpenApiConnection', 'Select', 'Query'):
            action.setdefault('runtimeConfiguration', {})['secureData'] = {'properties': ['inputs', 'outputs']}
    entries[definition_path] = json.dumps(flow, ensure_ascii=False, indent=2).encode('utf-8')
    manifest['details']['description'] = 'Candidate 2026-09-24: resolve unique Ticket through Intake links; archive inbound replies without changing Ticket status. Tenant import/UAT required.'
    for resource in manifest['resources'].values():
        if resource['type'] == 'Microsoft.Flow/flows':
            resource['suggestedCreationType'] = 'Update'
    entries['manifest.json'] = json.dumps(manifest, ensure_ascii=False, indent=2).encode('utf-8')
    output.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED) as archive:
        for name, content in entries.items():
            archive.writestr(name, content)
    summary = {'sourceSha256': hashlib.sha256(source.read_bytes()).hexdigest(),
               'outputSha256': hashlib.sha256(output.read_bytes()).hexdigest(), 'actionCount': action_count,
               'changedEntries': ['manifest.json', definition_path], 'tenantValidated': False,
               'siteUrl': site, 'outlookConnectionMailbox': mailbox}
    output.with_suffix('.validation.json').write_text(json.dumps(summary, indent=2), encoding='utf-8')
    return summary


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', required=True)
    parser.add_argument('--output', required=True)
    args = parser.parse_args()
    print('WARNING: build_package.py is deprecated; output lacks the To/Cc normalization actions.', file=sys.stderr)
    print(json.dumps(build(args.source, args.output), indent=2))
