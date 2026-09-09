"""Build the inactive outbound solution from the user's exported template.

Generation is local only; this script never imports, activates or invokes a flow.
"""

import argparse
import copy
import hashlib
import json
from pathlib import Path
import uuid
import xml.etree.ElementTree as ET
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


HERE = Path(__file__).resolve().parent
REPO = HERE.parents[3]
SITE = "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat"
SOLUTION_NAME = "CTINTSSCommunicationDraft"
DISPLAY_NAME = "TSS Communication - Outbound - Draft ZIP"
VERSION = "1.0.0.2"
FLOW_ID = str(uuid.uuid5(uuid.NAMESPACE_URL, "https://ctin.vn/flows/tss-communication-outbound-draft-zip"))
CONNECTION = "ctin_TSSCommunicationDraftSharePoint"
OUTLOOK_CONNECTION = "ctin_TSSCommunicationDraftOutlook"
WORKFLOW_FILE = f"Workflows/TSSCommunicationOutboundDraft-{FLOW_ID.upper()}.json"
SCHEMA_FILE = REPO / ".docs/knowledge/sharepoint/full-schema/ho-tro-ky-thuat-sharepoint-schema-full.json"


def literal(value):
    return "'" + value.replace("'", "''") + "'"


def function(name, *arguments):
    return name + "(" + ", ".join(arguments) + ")"


def normalized(value):
    return f"toLower(trim(coalesce({value}, '')))"


def json_body(payload):
    """String parameter for SharePoint HttpRequest, retaining typed JSON values.

    setProperty avoids interpolating unescaped user text into a JSON template.
    """
    result = "json('{}')"
    for key, value in payload.items():
        expression = value[1:] if isinstance(value, str) and value.startswith('@') else function('json', literal(json.dumps(value, ensure_ascii=False)))
        result = function('setProperty', result, literal(key), expression)
    return '@' + function('string', result)


def branch(*pairs):
    """Sequential action siblings; nested references retain their scopes."""
    actions = {}
    previous = None
    for name, action in pairs:
        action["runAfter"] = {previous: ["Succeeded"]} if previous else {}
        actions[name] = action
        previous = name
    return actions


def stop(name, message, status=400):
    from dispatch_claim import result_stop
    codes = {'sender_profile': 'TKT_COMM_PROFILE_NOT_FOUND', 'message_found': 'TKT_COMM_DUPLICATE_OPERATION',
        'message_context': 'TKT_COMM_CONCURRENCY_CONFLICT', 'thread_context': 'TKT_COMM_THREAD_NOT_FOUND',
        'vendor_profile': 'TKT_COMM_PROFILE_NOT_FOUND'}
    return result_stop(name, status, 'Failed', 'Failed', codes.get(name, 'TKT_COMM_PERMISSION_DENIED'))


def condition(expression, failure, success=None):
    return {"type": "If", "expression": {"and": [{"equals": ["@" + expression, True]}]},
            "actions": success or {}, "else": {"actions": failure}}


def get(uri):
    return {"type": "OpenApiConnection", "inputs": {
        "parameters": {"dataset": SITE, "parameters/method": "GET", "parameters/uri": uri,
                       "parameters/headers": {"Accept": "application/json;odata=verbose"}},
        "host": {"apiId": "/providers/Microsoft.PowerApps/apis/shared_sharepointonline",
                 "connectionName": "shared_sharepointonline", "operationId": "HttpRequest"},
    }, "runtimeConfiguration": {"secureData": {"properties": ["inputs", "outputs"]}}}


def item_uri(list_name, item_id, select, expand=""):
    suffix = "?$select=" + select + ("&$expand=" + expand if expand else "")
    return "@" + function("concat", literal(f"_api/web/lists/getbytitle('{list_name}')/items("),
                           f"string({item_id})", literal(")" + suffix))


def build_definition(template):
    from dispatch_claim import build_claim_actions, result_stop
    from dispatch_common import choose, variable, guard
    from dispatch_content import VARIABLES as CONTENT_VARIABLES, build_content_actions
    from dispatch_provider import VARIABLES as PROVIDER_VARIABLES, build_provider_actions, build_proof_actions
    from dispatch_persistence import build_persistence_actions
    document = copy.deepcopy(template)
    props = document["properties"]
    props["connectionReferences"] = {"shared_sharepointonline": {
        "api": {"name": "shared_sharepointonline"},
        "connection": {"connectionReferenceLogicalName": CONNECTION}, "runtimeSource": "embedded",
    }, "shared_office365": {
        "api": {"name": "shared_office365"},
        "connection": {"connectionReferenceLogicalName": OUTLOOK_CONNECTION}, "runtimeSource": "embedded",
    }}
    definition = props["definition"]
    definition["contentVersion"] = VERSION
    contract = json.loads((REPO / "docs/integrations/tkt-communication-command.schema.json").read_text(encoding="utf-8"))
    # The HTTP trigger uses the same portable schema already entered manually.
    # Its Customer/Vendor conditional requirement is enforced by the first guard.
    schema = {k: contract[k] for k in ("type", "additionalProperties", "required", "properties")}
    schema["properties"]["contractVersion"] = {"type": "string", "enum": ["1.0"]}
    for field in ("operation", "audience"):
        schema["properties"][field]["type"] = "string"
    definition["triggers"] = {"manual": {"type": "Request", "kind": "Http", "inputs": {
        "triggerAuthenticationType": "All", "schema": schema,
    }}}
    msg = "first(body('Get_message')?['d']?['results'])"
    thread = "body('Get_thread')?['d']"
    ticket = "body('Get_ticket')?['d']"
    profile = "body('Get_sender_profile')?['d']"
    scope_key = normalized(profile + "?['ScopeKey']")
    thread_mailbox = normalized(thread + "?['SenderMailbox']")
    sender_guard = (
        "or(and(equals(triggerBody()?['audience'], 'Customer'), not(contains(triggerBody(), 'senderProfileId'))), "
        "and(equals(triggerBody()?['audience'], 'Vendor'), greater(coalesce(triggerBody()?['senderProfileId'], 0), 0)))"
    )
    message_uri = "@" + function("concat", literal(
        "_api/web/lists/getbytitle('TSS_TicketCommunicationMessages')/items?"
        "$select=Id,MessageKey,ThreadId/Id,ThreadId/ThreadKey,TicketId/Id,Direction,FromAddress,"
        "ToRecipientsJson,CcRecipientsJson,ReplyToJson,Subject,BodyContentUrl,AttachmentsJson,"
        "ArchiveStatus,DeliveryStatus,NotificationLogId/Id,IdempotencyKey,CorrelationId,"
        "InternetMessageId,GraphImmutableId,CurrentProviderMessageId,SentAt,ActorEmail,Created"
        "&$expand=ThreadId,TicketId,NotificationLogId&$top=2&$filter="),
        "uriComponent(concat('MessageKey eq ', decodeUriComponent('%27'), "
        "replace(triggerBody()?['messageKey'], decodeUriComponent('%27'), decodeUriComponent('%27%27')), "
        "decodeUriComponent('%27')))"
    )
    # Snapshot precedence follows TicketSharePointMapper and VendorProfileResolutionPolicy.
    project_text = "trim(coalesce(body('Get_ticket_project_text')?['d']?['ProjectSnapshotJson'], ''))"
    snapshot = "outputs('Compose_project_snapshot')?['snapshot']"
    project_id = f"coalesce({ticket}?['ProjectId']?['Id'], 0)"
    project_root = f"trim(coalesce({ticket}?['ProjectCode'], ''))"
    project_lookup = f"trim(coalesce({ticket}?['ProjectId']?['ProjectCode'], ''))"
    fallback = f"if(not(empty({project_root})), {project_root}, if(not(empty({project_lookup})), {project_lookup}, string({project_id})))"
    project_key = f"if(equals({snapshot}, null), {fallback}, if(empty({snapshot}?['code']), string({project_id}), {snapshot}?['code']))"
    project_branch = branch(
        ("Get_ticket_project_text", get("@" + function("concat",
            literal("_api/web/lists/getbytitle('TSS_Tickets')/items("),
            f"string({ticket}?['Id'])", literal(")/FieldValuesAsText?$select=ProjectSnapshotJson")))),
        ("Compose_project_snapshot", {"type": "Compose", "inputs":
            "@json(concat('{\"snapshot\":', if(empty(" + project_text + "), 'null', " + project_text + "), '}'))"}),
        ("Check_project_scope", condition(
            f"and(greater({project_id}, 0), not(empty({scope_key})), "
            f"equals({scope_key}, {normalized(project_key)}))",
            stop("project_scope", "Profile gửi không thuộc phạm vi dự án của ticket."))),
    )
    # No guessed North/South codes and no implicit wildcard for 'Toàn quốc'.
    region_rows = "coalesce(body('Get_customer_region')?['d']?['results'], json('[]'))"
    region = f"first(if(empty({region_rows}), json('[{{}}]'), {region_rows}))?['Region']"
    region_branch = branch(
        ("Get_customer_region", get("@" + function("concat", literal(
            "_api/web/lists/getbytitle('TSS_Customers')/items?$select=Id,Region&$filter=Id eq "),
            f"string(coalesce({ticket}?['CustomerId']?['Id'], 0))", literal("&$top=1")))),
        ("Check_region_scope", condition(
            f"and(equals(length({region_rows}), 1), not(empty({scope_key})), "
            f"equals({scope_key}, {normalized(region)}))",
            stop("region_scope", "Không xác định được vùng khách hàng hoặc profile gửi không khớp vùng của ticket."))),
    )
    scope_switch = {"type": "Switch", "expression": "@" + profile + "?['ScopeType']", "cases": {
        "Global": {"case": "Global", "actions": {}},
        "Region": {"case": "Region", "actions": region_branch},
        "Project": {"case": "Project", "actions": project_branch},
        "Service": {"case": "Service", "actions": stop("service_not_configured",
            "Chưa chốt nguồn ScopeKey cho Service. Bản nháp dừng tại đây và không gửi email.", 501)},
    }, "default": {"actions": stop("invalid_scope", "ScopeType của profile gửi không hợp lệ.")}}
    mailbox = normalized(profile + "?['SenderMailbox']")
    vendor_checks = function("and",
        f"equals({profile}?['IsActive'], true)",
        f"greater(coalesce({profile}?['VendorId']?['Id'], 0), 0)",
        f"equals({profile}?['VendorId']?['Id'], {thread}?['VendorId']?['Id'])",
        f"not(empty({mailbox}))", f"equals({mailbox}, {thread_mailbox})",
        f"lessOrEquals(ticks(coalesce({profile}?['EffectiveFrom'], '0001-01-01T00:00:00Z')), ticks(utcNow()))",
        f"greater(ticks(coalesce({profile}?['EffectiveTo'], '9999-12-31T23:59:59Z')), ticks(utcNow()))",
    )
    vendor = branch(
        ("Get_sender_profile", get(item_uri("TSS_VendorCommunicationProfiles", thread + "?['MailboxProfileId']?['Id']",
            "Id,ProfileKey,VendorId/Id,SenderMailbox,ToRecipientsJson,CcRecipientsJson,ReplyToJson,"
            "IsActive,EffectiveFrom,EffectiveTo,ScopeType,ScopeKey", "VendorId"))),
        ("Check_vendor_profile", condition(vendor_checks,
            stop("vendor_profile", "Profile gửi của Hãng không hợp lệ, ngoài thời hạn hiệu lực hoặc không khớp cuộc trao đổi."),
            branch(("Switch_vendor_scope", scope_switch)))),
    )
    base_actions = branch(
        ("Check_sender_profile", condition(sender_guard, stop("sender_profile", "audience và senderProfileId không khớp."))),
        ("Get_message", get(message_uri)),
        ("Check_message_found", condition("equals(length(body('Get_message')?['d']?['results']), 1)",
            stop("message_found", "Không tìm thấy email hoặc messageKey bị trùng."))),
        ("Check_message_context", condition(function("and",
            f"equals({msg}?['ThreadId']?['ThreadKey'], triggerBody()?['threadKey'])", f"equals({msg}?['Direction'], 'Outbound')",
            f"equals({msg}?['MessageKey'], triggerBody()?['messageKey'])", f"equals({msg}?['IdempotencyKey'], triggerBody()?['idempotencyKey'])",
            f"equals({msg}?['CorrelationId'], triggerBody()?['correlationId'])"),
            stop("message_context", "Email không thuộc threadKey yêu cầu hoặc không phải email gửi đi."))),
        ("Get_thread", get(item_uri("TSS_TicketCommunicationThreads", msg + "?['ThreadId']?['Id']",
            "Id,ThreadKey,TicketId/Id,Audience,VendorId/Id,MailboxProfileId/Id,RmaCaseId/Id,SenderMailbox,Status,LastMessageAt,LastOutboundAt", "TicketId,VendorId,MailboxProfileId,RmaCaseId"))),
        ("Check_thread_context", condition(function("and",
            f"equals({thread}?['ThreadKey'], triggerBody()?['threadKey'])",
            f"equals({thread}?['Audience'], triggerBody()?['audience'])",
            f"equals({thread}?['TicketId']?['Id'], {msg}?['TicketId']?['Id'])",
            f"equals(coalesce({thread}?['MailboxProfileId']?['Id'], 0), coalesce(triggerBody()?['senderProfileId'], 0))",
            f"or(equals({thread}?['Audience'], 'Vendor'), and(equals(coalesce({thread}?['VendorId']?['Id'], 0), 0), equals(coalesce({thread}?['RmaCaseId']?['Id'], 0), 0)))"),
            stop("thread_context", "Thông tin cuộc trao đổi, ticket hoặc profile gửi không khớp với yêu cầu."))),
        ("Get_ticket", get(item_uri("TSS_Tickets", thread + "?['TicketId']?['Id']",
            "Id,TicketCode,Status,RequesterEmail,ProjectCode,CustomerId/Id,ProjectId/Id,ProjectId/ProjectCode,"
            "DeviceId/Id,CustomerSnapshotJson,ProjectSnapshotJson,DeviceSnapshotJson", "CustomerId,ProjectId,DeviceId"))),
    )
    needs_new = function('and', "not(equals(triggerBody()?['operation'], 'ReconcileOutbound'))", f"not(equals({msg}?['DeliveryStatus'], 'Sent'))",
        f"empty(trim(coalesce({msg}?['GraphImmutableId'], '')))", f"empty(trim(coalesce({msg}?['CurrentProviderMessageId'], '')))")
    validation = branch(
        ('Check_thread_open', guard('thread_closed', f"not(equals({thread}?['Status'], 'Closed'))", 'TKT_COMM_PERMISSION_DENIED')),
        ('Is_vendor', condition(f"equals({thread}?['Audience'], 'Vendor')", {}, vendor)),
        *build_content_actions().items(),
    )
    # Power Automate supports one initialized variable per action, at flow root.
    actions = branch(*[('Initialize_' + name, {'type': 'InitializeVariable', 'inputs': {'variables': [
        {'name': name, 'type': kind, 'value': value}]}}) for name, (kind, value) in {**CONTENT_VARIABLES, **PROVIDER_VARIABLES}.items()])
    last_initializer = next(reversed(actions))
    actions.update({
        'Validate_base_records': {'type': 'Scope', 'actions': base_actions, 'runAfter': {last_initializer: ['Succeeded']}},
        'Handle_base_failure': {'type': 'Scope', 'actions': result_stop('base_failure', 400, 'Failed', 'Failed', 'TKT_COMM_PERMISSION_DENIED'),
            'runAfter': {'Validate_base_records': ['Failed', 'TimedOut']}},
        'Validate_new_dispatch': {'type': 'Scope', 'actions': {'Check_new_dispatch': choose(needs_new, validation)},
            'runAfter': {'Validate_base_records': ['Succeeded']}},
        'Handle_content_failure': {'type': 'Scope', 'actions': result_stop('content_failure', 400, 'Failed', 'Failed', 'TKT_COMM_ARCHIVE_WARNING'),
            'runAfter': {'Validate_new_dispatch': ['Failed', 'TimedOut']}},
    })
    claims = build_claim_actions({'Set_claim_route': variable('DispatchRoute', 'claimed')}, {'Set_reconcile_route': variable('DispatchRoute', 'reconcile')})
    claims['Get_outbox']['runAfter'] = {'Validate_new_dispatch': ['Succeeded']}
    actions.update(claims)
    actions['Handle_outbox_read_failure'] = {'type': 'Scope', 'actions': result_stop('outbox_read_failure', 400, 'Failed', 'Failed', 'TKT_COMM_CONCURRENCY_CONFLICT'),
        'runAfter': {'Get_outbox': ['Failed', 'TimedOut']}}
    provider_actions = build_provider_actions()
    provider_actions['Load_existing_provider_id']['runAfter'] = {'Check_identity': ['Succeeded']}
    actions.update(provider_actions)
    actions['Reconcile_delivery'] = {'type': 'Scope', 'actions': branch(*build_proof_actions().items(), *build_persistence_actions().items()),
        'runAfter': {'Dispatch_new_claim': ['Succeeded', 'Failed', 'TimedOut']}}
    actions['Handle_reconciliation_failure'] = {'type': 'Scope',
        'actions': result_stop('reconciliation_failure', 504, 'Accepted', 'Processing', 'TKT_COMM_DELIVERY_UNCERTAIN'),
        'runAfter': {'Reconcile_delivery': ['Failed', 'TimedOut']}}
    definition['actions'] = actions
    return document


def build_package(template_path, output):
    with ZipFile(template_path) as source:
        custom = ET.fromstring(source.read("customizations.xml"))
        manifest = ET.fromstring(source.read("solution.xml"))
        old_json = next(n for n in source.namelist() if n.startswith("Workflows/") and n.endswith(".json"))
        document = build_definition(json.loads(source.read(old_json)))
        content_types = source.read("[Content_Types].xml")
    flow = custom.find("./Workflows/Workflow")
    flow.set("WorkflowId", "{" + FLOW_ID + "}")
    flow.set("Name", DISPLAY_NAME)
    flow.find("JsonFileName").text = "/" + WORKFLOW_FILE
    flow.find("StateCode").text = "0"
    flow.find("StatusCode").text = "1"
    for label in flow.findall("./LocalizedNames/LocalizedName"):
        label.set("description", DISPLAY_NAME)
    references = custom.find("connectionreferences")
    reference = copy.deepcopy(next(r for r in references if r.get("connectionreferencelogicalname") == "ctin_TSSCommunicationSharePoint"))
    outlook_reference = copy.deepcopy(next(r for r in references if r.get("connectionreferencelogicalname") == "ctin_TSSCommunicationOutlook"))
    references.clear()
    reference.set("connectionreferencelogicalname", CONNECTION)
    reference.find("connectionreferencedisplayname").text = "TSS Communication Draft - SharePoint"
    references.append(reference)
    outlook_reference.set('connectionreferencelogicalname', OUTLOOK_CONNECTION)
    outlook_reference.find('connectionreferencedisplayname').text = 'TSS Communication Draft - Outlook'
    references.append(outlook_reference)
    solution = manifest.find("SolutionManifest")
    solution.find("UniqueName").text = SOLUTION_NAME
    solution.find("Version").text = VERSION
    solution.find("Managed").text = "0"
    for label in solution.findall("./LocalizedNames/LocalizedName"):
        label.set("description", "CTIN TSS Communication Draft")
    for desc in solution.findall("./Descriptions/Description"):
        desc.set("description", "Outbound dispatch với gateway xác thực, ETag claim và Graph reconciliation. Import ở trạng thái Off.")
    roots = solution.find("RootComponents")
    roots.clear()
    ET.SubElement(roots, "RootComponent", {"type": "29", "id": "{" + FLOW_ID + "}", "behavior": "0"})
    ET.register_namespace("xsi", "http://www.w3.org/2001/XMLSchema-instance")
    data = {
        "customizations.xml": ET.tostring(custom, encoding="utf-8", xml_declaration=True),
        "solution.xml": ET.tostring(manifest, encoding="utf-8", xml_declaration=True),
        WORKFLOW_FILE: (json.dumps(document, ensure_ascii=False, indent=2) + "\n").encode("utf-8"),
        "[Content_Types].xml": content_types,
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(output, "w", compression=ZIP_DEFLATED) as target:
        for name, content in data.items():
            info = ZipInfo(name, date_time=(2026, 9, 6, 0, 0, 0))
            info.compress_type = ZIP_DEFLATED
            target.writestr(info, content)
    (HERE / "definition.json").write_bytes(data[WORKFLOW_FILE])
    report = {"package": str(output), "solution": SOLUTION_NAME, "flowName": DISPLAY_NAME,
              "flowId": FLOW_ID, "version": VERSION, "state": "Draft/Off",
              "site": SITE, "authentication": "Anyone (All)", "stage": "outbound-dispatch-local-verified",
              "sourceTemplateSha256": hashlib.sha256(template_path.read_bytes()).hexdigest(),
              "schemaSnapshotSha256": hashlib.sha256(SCHEMA_FILE.read_bytes()).hexdigest(),
              "packageSha256": hashlib.sha256(output.read_bytes()).hexdigest(),
              "importedIntoTenant": False, "runtimeTested": False}
    (HERE / "package-info.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--template", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if args.template.resolve() == args.output.resolve():
        parser.error("Output must not overwrite the user's source export.")
    print(json.dumps(build_package(args.template, args.output), ensure_ascii=False, indent=2))
