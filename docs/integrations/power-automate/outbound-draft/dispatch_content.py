"""Read and validate authoritative recipients/archive content before taking a claim."""

from build_package import SITE, branch, function, literal, normalized, get, item_uri
from dispatch_claim import MSG
from dispatch_common import (THREAD, TICKET, PROFILE, ARCHIVE_ROOT, CUSTOMER_MAILBOX, MAX_FILE_SIZE,
    choose, guard, compose, variable, each, parsed_array, file_metadata, file_content, email_valid, sanitize_actions)

VARIABLES = {
    "Sanitized": ("string", ""), "SanitizeBad": ("boolean", False), "SanitizeDot": ("boolean", False),
    "RecipientInvalid": ("boolean", False), "ArchiveInvalid": ("boolean", False),
    "ToAddresses": ("array", []), "CcAddresses": ("array", []), "ReplyAddresses": ("array", []),
    "ToGraph": ("array", []), "CcGraph": ("array", []), "ReplyGraph": ("array", []),
    "VendorAddresses": ("array", []), "VendorReplyAddresses": ("array", []),
    "TicketVendorId": ("integer", 0), "NextProfilePage": ("string", ""), "ProfilePages": ("integer", 0),
    "PreparedAttachments": ("array", []),
}
ADDRESS_SCHEMA = {"type": "object", "required": ["address", "source"], "properties": {
    "address": {"type": "string"}, "source": {"type": "string", "enum": ["Profile", "TicketRequester", "InboundCarryForward", "Manual"]},
}}
ATTACHMENT_SCHEMA = {"type": "object", "required": ["attachmentKey", "fileName", "size", "url", "archiveStatus"], "properties": {
    "attachmentKey": {"type": "string", "minLength": 1}, "fileName": {"type": "string", "minLength": 1},
    "size": {"type": "integer", "minimum": 0, "maximum": MAX_FILE_SIZE}, "url": {"type": "string", "minLength": 1},
    "contentType": {"type": "string"}, "archiveStatus": {"type": "string", "enum": ["Succeeded"]},
}}


def add_catalog(prefix, source, target="VendorAddresses"):
    address = normalized(f"items('{prefix}_addresses')?['address']")
    return (prefix + "_addresses", each(source, {prefix + "_add": variable(target, "@" + address, "AppendToArrayVariable")}))


def recipient_actions(kind, source):
    loop = "Normalize_" + kind
    address = f"outputs('{kind}_address')"
    seen = kind + "Addresses"
    graph = kind + "Graph"
    vendor = "equals(triggerBody()?['audience'], 'Vendor')"
    requester = normalized(TICKET + "?['RequesterEmail']")
    allowed = "VendorReplyAddresses" if kind == "Reply" else "VendorAddresses"
    valid = function("and", email_valid(address),
        f"or(not({vendor}), contains(variables('{allowed}'), {address}))",
        f"or(not({vendor}), not(equals({address}, {requester})))")
    if kind == "Reply":
        valid = function("and", valid, vendor)
    else:
        valid = function("and", valid, f"or({vendor}, not(contains(variables('VendorAddresses'), {address})))")
    unseen = f"not(contains(variables('{seen}'), {address}))"
    if kind == "Cc":
        unseen = function("and", unseen, f"not(contains(variables('ToAddresses'), {address}))")
    return (loop, each(source, branch(
        (kind + "_address", compose("@" + normalized(f"items('{loop}')?['address']"))),
        (kind + "_valid", choose(valid, no={kind + "_invalid": variable("RecipientInvalid", True)})),
        (kind + "_unique", choose(unseen, branch(
            (kind + "_remember", variable(seen, "@" + address, "AppendToArrayVariable")),
            (kind + "_graph", variable(graph, {"emailAddress": {"address": "@" + address}}, "AppendToArrayVariable")),
        ))),
    )))


def ticket_vendor_actions():
    device = f"coalesce({TICKET}?['DeviceId']?['Id'], 0)"
    project = f"coalesce({TICKET}?['ProjectId']?['Id'], 0)"
    return branch(
        ("Get_device_vendor_if_needed", choose(f"greater({device}, 0)", branch(
            ("Get_device_vendor", get(item_uri("TSS_Devices", device, "Id,VendorId/Id", "VendorId"))),
            ("Set_device_vendor", variable("TicketVendorId", "@coalesce(body('Get_device_vendor')?['d']?['VendorId']?['Id'], 0)")),
        ))),
        ("Get_project_vendor_if_needed", choose(f"and(equals(variables('TicketVendorId'), 0), greater({project}, 0))", branch(
            ("Get_project_vendor", get(item_uri("TSS_Projects", project, "Id,VendorId/Id", "VendorId"))),
            ("Set_project_vendor", variable("TicketVendorId", "@coalesce(body('Get_project_vendor')?['d']?['VendorId']?['Id'], 0)")),
        ))),
        ("Check_ticket_vendor", guard("ticket_vendor", f"or(equals(triggerBody()?['audience'], 'Customer'), and(greater(variables('TicketVendorId'), 0), equals(variables('TicketVendorId'), {THREAD}?['VendorId']?['Id'])))", "TKT_COMM_PERMISSION_DENIED")),
    )


def vendor_catalog_actions():
    first_uri = "@" + function("concat", literal("_api/web/lists/getbytitle('TSS_VendorCommunicationProfiles')/items?"
        "$select=Id,VendorId/Id,ToRecipientsJson,CcRecipientsJson&$expand=VendorId&$top=200&$filter=IsActive eq 1 and VendorIdId eq "),
        "string(variables('TicketVendorId'))")
    page_row = "items('Profile_page_rows')"
    next_url = "coalesce(body('Get_profile_page')?['d']?['__next'], '')"
    next_valid = f"or(empty({next_url}), startsWith({next_url}, {literal(SITE + '/_api/')}))"
    page = branch(
        ("Get_profile_page", get("@variables('NextProfilePage')")),
        ("Profile_page_rows", each("body('Get_profile_page')?['d']?['results']", branch(
            ("Parse_catalog_to", parsed_array(page_row + "?['ToRecipientsJson']", ADDRESS_SCHEMA)),
            ("Parse_catalog_cc", parsed_array(page_row + "?['CcRecipientsJson']", ADDRESS_SCHEMA)),
            add_catalog("Catalog", "union(body('Parse_catalog_to'), body('Parse_catalog_cc'))"),
        ))),
        ("Validate_profile_next", choose(next_valid,
            {"Set_profile_next": variable("NextProfilePage", "@" + function("replace", next_url, literal(SITE + "/"), literal("")))},
            branch(("Profile_next_invalid", variable("RecipientInvalid", True)), ("Stop_profile_paging", variable("NextProfilePage", ""))))),
        ("Increment_profile_page", variable("ProfilePages", 1, "IncrementVariable")),
    )
    customer = branch(
        ("Read_customer_vendor_catalog", choose("greater(variables('TicketVendorId'), 0)", branch(
            ("Start_profile_paging", variable("NextProfilePage", first_uri)),
            ("Read_profile_pages", {"type": "Until", "expression": "@or(empty(variables('NextProfilePage')), greaterOrEquals(variables('ProfilePages'), 20))",
                "limit": {"count": 20, "timeout": "PT5M"}, "actions": page}),
            ("Check_profile_paging_complete", guard("profile_page_limit", "and(empty(variables('NextProfilePage')), not(variables('RecipientInvalid')))", "TKT_COMM_RECIPIENT_INVALID")),
        ))),
    )
    vendor = branch(
        ("Parse_profile_to", parsed_array(PROFILE + "?['ToRecipientsJson']", ADDRESS_SCHEMA)),
        ("Parse_profile_cc", parsed_array(PROFILE + "?['CcRecipientsJson']", ADDRESS_SCHEMA)),
        ("Parse_profile_reply", parsed_array(PROFILE + "?['ReplyToJson']", ADDRESS_SCHEMA)),
        add_catalog("Approved", "union(body('Parse_profile_to'), body('Parse_profile_cc'))"),
        add_catalog("Approved_reply", "body('Parse_profile_reply')", "VendorReplyAddresses"),
    )
    return choose("equals(triggerBody()?['audience'], 'Vendor')", vendor, customer)


def url_matches(actual, expected):
    decoded = f"decodeUriComponent(coalesce({actual}, ''))"
    return function("or", f"equals({decoded}, {expected})", f"equals({decoded}, concat('https://ctinhn.sharepoint.com', {expected}))")


def archive_actions():
    attachment = "items('Validate_attachment_archive')"
    path = "outputs('Attachment_archive_path')"
    metadata = "body('Get_attachment_metadata')?['d']"
    attachment_valid = function("and", url_matches(attachment + "?['url']", path),
        f"not(empty(trim({attachment}?['attachmentKey'])))", f"not(empty(trim({attachment}?['fileName'])))",
        f"contains(json('[\"pdf\",\"txt\",\"log\",\"csv\",\"png\",\"jpg\",\"jpeg\",\"doc\",\"docx\",\"xls\",\"xlsx\",\"zip\"]'), toLower(last(split({attachment}?['fileName'], '.'))))")
    attachment_actions = branch(
        *sanitize_actions("Attachment_key", attachment + "?['attachmentKey']").items(),
        *sanitize_actions("Attachment_name", attachment + "?['fileName']").items(),
        ("Attachment_archive_path", compose("@concat(outputs('Archive_folder'), '/attachments/', outputs('Attachment_key_safe'), '-', outputs('Attachment_name_safe'))")),
        ("Check_attachment_reference", choose(attachment_valid, branch(
            ("Get_attachment_metadata", file_metadata(path)),
            ("Check_attachment_size", choose(f"and(equals({metadata}?['Exists'], true), equals(int({metadata}?['Length']), {attachment}?['size']))", branch(
                ("Prepare_attachment", variable("PreparedAttachments", {"path": "@" + path,
                    "fileName": "@" + attachment + "?['fileName']", "size": "@" + attachment + "?['size']",
                    "contentType": "@" + function("if", f"empty({attachment}?['contentType'])", literal("application/octet-stream"), attachment + "?['contentType']")}, "AppendToArrayVariable")),
            ), {"Attachment_size_invalid": variable("ArchiveInvalid", True)})),
        ), {"Attachment_reference_invalid": variable("ArchiveInvalid", True)})),
    )
    return branch(
        *sanitize_actions("Ticket_path", TICKET + "?['TicketCode']", segment=True).items(),
        *sanitize_actions("Thread_path", THREAD + "?['ThreadKey']", segment=True).items(),
        *sanitize_actions("Message_path", MSG + "?['MessageKey']", segment=True).items(),
        ("Archive_folder", compose("@" + function("concat", literal(ARCHIVE_ROOT + "/ticket/"), "outputs('Ticket_path_safe')",
            literal("/thread/"), "outputs('Thread_path_safe')", literal("/message/"), "outputs('Message_path_safe')"))),
        ("Archive_body_path", compose("@concat(outputs('Archive_folder'), '/body.html')")),
        ("Check_archive_reference", guard("body_archive", function("and",
            *[f"not(equals(outputs('{prefix}_safe'), '-'))" for prefix in ("Ticket_path", "Thread_path", "Message_path")],
            f"equals({MSG}?['ArchiveStatus'], 'Succeeded')",
            url_matches(MSG + "?['BodyContentUrl']?['Url']", "outputs('Archive_body_path')")))),
        ("Get_body_content", file_content("outputs('Archive_body_path')")),
        ("Body_html", compose("@base64ToString(body('Get_body_content')?['$content'])")),
        ("Check_body_nonempty", guard("empty_body", "not(empty(trim(outputs('Body_html'))))")),
        ("Parse_attachments", parsed_array(MSG + "?['AttachmentsJson']", ATTACHMENT_SCHEMA)),
        ("Validate_attachment_archive", each("body('Parse_attachments')", attachment_actions)),
        ("Check_all_attachment_archives", guard("attachment_archive", "and(not(variables('ArchiveInvalid')), equals(length(variables('PreparedAttachments')), length(body('Parse_attachments'))))")),
    )


def build_content_actions():
    from_address = normalized(MSG + "?['FromAddress']")
    thread_mailbox = normalized(THREAD + "?['SenderMailbox']")
    return branch(
        ("Check_sender_mailbox", guard("sender_mailbox", function("and", email_valid(from_address),
            f"equals({from_address}, {thread_mailbox})",
            f"or(equals(triggerBody()?['audience'], 'Vendor'), equals({from_address}, {literal(CUSTOMER_MAILBOX)}))"), "TKT_COMM_PERMISSION_DENIED")),
        ("Check_subject", guard("subject", f"and(not(empty(trim(coalesce({MSG}?['Subject'], '')))), lessOrEquals(length({MSG}?['Subject']), 255))", "TKT_COMM_DELIVERY_FAILED")),
        *ticket_vendor_actions().items(),
        ("Load_vendor_address_catalog", vendor_catalog_actions()),
        ("Parse_to", parsed_array(MSG + "?['ToRecipientsJson']", ADDRESS_SCHEMA)),
        ("Parse_cc", parsed_array(MSG + "?['CcRecipientsJson']", ADDRESS_SCHEMA)),
        ("Parse_reply", parsed_array(MSG + "?['ReplyToJson']", ADDRESS_SCHEMA)),
        recipient_actions("To", "body('Parse_to')"), recipient_actions("Cc", "body('Parse_cc')"), recipient_actions("Reply", "body('Parse_reply')"),
        ("Check_recipients", guard("recipients", "and(not(variables('RecipientInvalid')), greater(length(variables('ToGraph')), 0))", "TKT_COMM_RECIPIENT_INVALID")),
        *archive_actions().items(),
    )
