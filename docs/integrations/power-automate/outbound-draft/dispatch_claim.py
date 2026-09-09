"""Task 1a: Power Automate admission/ETag claim graph for outbound dispatch.

Builds WDL action fragments only (no send, no packaging). Reuses the
expression helpers from build_package.py so generated syntax stays consistent
with the rest of the flow definition.
"""

import copy

from build_package import SITE, branch, function, literal, json_body

SAFE_ERROR_CODES = {
    "TKT_COMM_THREAD_NOT_FOUND", "TKT_COMM_PROFILE_NOT_FOUND", "TKT_COMM_PROFILE_AMBIGUOUS",
    "TKT_COMM_RECIPIENT_INVALID", "TKT_COMM_AUDIENCE_MIXED", "TKT_COMM_PERMISSION_DENIED",
    "TKT_COMM_CONCURRENCY_CONFLICT", "TKT_COMM_DUPLICATE_OPERATION", "TKT_COMM_DELIVERY_FAILED",
    "TKT_COMM_DELIVERY_UNCERTAIN", "TKT_COMM_ARCHIVE_WARNING", "TKT_COMM_INBOUND_AMBIGUOUS",
    "TKT_COMM_RMA_MISMATCH",
}

MSG = "first(body('Get_message')?['d']?['results'])"
OUTBOX_ROW = "first(coalesce(body('Get_outbox')?['d']?['results'], json('[]')))"
OUTBOX_COUNT = "length(coalesce(body('Get_outbox')?['d']?['results'], json('[]')))"


def if_action(expression, then_actions, else_actions):
    return {"type": "If", "expression": {"and": [{"equals": ["@" + expression, True]}]},
            "actions": then_actions, "else": {"actions": else_actions}}


def odata_string_filter(field, value_expr):
    return function("uriComponent", function("concat", literal(f"{field} eq "),
        "decodeUriComponent('%27')",
        function("replace", value_expr, "decodeUriComponent('%27')", "decodeUriComponent('%27%27')"),
        "decodeUriComponent('%27')"))


def raw_item_uri(list_name, item_id_expr):
    return "@" + function("concat", literal(f"_api/web/lists/getbytitle('{list_name}')/items("),
                           f"string({item_id_expr})", literal(")"))


def get_outbox_action():
    uri = "@" + function("concat", literal(
        "_api/web/lists/getbytitle('TSS_NotificationLogs')/items?"
        "$select=Id,EntityKey,IdempotencyKey,TicketId/Id,SourceModule,Channel,ActionType,Status,RetryCount,MaxRetries"
        "&$expand=TicketId&$top=2&$filter="),
        odata_string_filter("IdempotencyKey", MSG + "?['MessageKey']"))
    return {"type": "OpenApiConnection", "inputs": {
        "parameters": {"dataset": SITE, "parameters/method": "GET", "parameters/uri": uri,
                       "parameters/headers": {"Accept": "application/json;odata=verbose"}},
        "host": {"apiId": "/providers/Microsoft.PowerApps/apis/shared_sharepointonline",
                 "connectionName": "shared_sharepointonline", "operationId": "HttpRequest"},
    }, "runtimeConfiguration": {"secureData": {"properties": ["inputs", "outputs"]}}}


def merge_request(uri, etag_expr, body):
    return {"type": "OpenApiConnection", "inputs": {
        "parameters": {"dataset": SITE, "parameters/method": "POST", "parameters/uri": uri,
                       "parameters/headers": {
                           "Accept": "application/json;odata=verbose",
                           "Content-Type": "application/json;odata=nometadata",
                           "X-HTTP-Method": "MERGE",
                           "IF-MATCH": etag_expr,
                       },
                       "parameters/body": json_body(body)},
        "retryPolicy": {"type": "none"},
        "host": {"apiId": "/providers/Microsoft.PowerApps/apis/shared_sharepointonline",
                 "connectionName": "shared_sharepointonline", "operationId": "HttpRequest"},
    }, "runtimeConfiguration": {"secureData": {"properties": ["inputs", "outputs"]}}}


def result_stop(name, status, outcome, delivery_status, safe_error_code=None):
    if safe_error_code is not None and safe_error_code not in SAFE_ERROR_CODES:
        raise ValueError(f"safe_error_code not allowed: {safe_error_code}")
    body = {
        "contractVersion": "1.0",
        "idempotencyKey": "@triggerBody()?['idempotencyKey']",
        "messageKey": "@triggerBody()?['messageKey']",
        "correlationId": "@triggerBody()?['correlationId']",
        "outcome": outcome,
        "deliveryStatus": delivery_status,
    }
    if safe_error_code is not None:
        body["safeErrorCode"] = safe_error_code
    return {
        f"Response_{name}": {
            "type": "Response", "kind": "Http",
            "inputs": {"statusCode": status, "headers": {"Content-Type": "application/json"}, "body": body},
            "runAfter": {},
        },
        f"Terminate_{name}": {
            "type": "Terminate", "inputs": {"runStatus": "Cancelled"},
            "runAfter": {f"Response_{name}": ["Succeeded"]},
        },
    }


def build_claim_actions(on_claimed, on_reconcile):
    if not on_claimed or not on_reconcile:
        raise ValueError("on_claimed and on_reconcile must be nonempty action dicts")
    on_claimed = copy.deepcopy(on_claimed)
    on_reconcile = copy.deepcopy(on_reconcile)

    identity_values_ok = function("and",
        f"equals({MSG}?['MessageKey'], triggerBody()?['messageKey'])",
        f"equals({MSG}?['IdempotencyKey'], triggerBody()?['idempotencyKey'])",
        f"equals({MSG}?['CorrelationId'], triggerBody()?['correlationId'])",
        f"equals({OUTBOX_ROW}?['EntityKey'], {MSG}?['MessageKey'])",
        f"equals({OUTBOX_ROW}?['IdempotencyKey'], {MSG}?['MessageKey'])",
        f"equals(coalesce({OUTBOX_ROW}?['TicketId']?['Id'], 0), coalesce({MSG}?['TicketId']?['Id'], 0))",
        f"equals({OUTBOX_ROW}?['SourceModule'], 'TKT')",
        f"equals({OUTBOX_ROW}?['Channel'], 'Email')",
        f"equals({OUTBOX_ROW}?['ActionType'], 'SendEmailReply')",
        f"or(equals(coalesce({MSG}?['NotificationLogId']?['Id'], 0), 0), "
        f"equals({MSG}?['NotificationLogId']?['Id'], {OUTBOX_ROW}?['Id']))",
    )

    provider_id_present = function("or",
        f"not(empty(trim(coalesce({MSG}?['GraphImmutableId'], ''))))",
        f"not(empty(trim(coalesce({MSG}?['CurrentProviderMessageId'], ''))))",
    )

    operation = "trim(triggerBody()?['operation'])"
    retry_count = f"coalesce({OUTBOX_ROW}?['RetryCount'], 0)"
    max_retries = f"coalesce({OUTBOX_ROW}?['MaxRetries'], 0)"
    eligible_pending = function("and",
        f"equals({MSG}?['DeliveryStatus'], 'Pending')",
        f"equals({OUTBOX_ROW}?['Status'], 'Pending')",
        f"or(equals({operation}, 'SendOutbound'), equals({operation}, 'RetryOutbound'))",
    )
    eligible_failed = function("and",
        f"equals({MSG}?['DeliveryStatus'], 'Failed')",
        f"equals({OUTBOX_ROW}?['Status'], 'Failed')",
        f"equals({operation}, 'RetryOutbound')",
        f"greaterOrEquals({retry_count}, 0)",
        f"greater({max_retries}, 0)",
        f"less({retry_count}, {max_retries})",
    )
    claim_eligible = function("or", eligible_pending, eligible_failed)

    msg_etag = f"{MSG}?['__metadata']?['etag']"
    outbox_etag = f"{OUTBOX_ROW}?['__metadata']?['etag']"
    etags_ok = function("and",
        f"not(empty(trim(coalesce({msg_etag}, ''))))",
        f"not(equals(trim(coalesce({msg_etag}, '')), '*'))",
        f"not(empty(trim(coalesce({outbox_etag}, ''))))",
        f"not(equals(trim(coalesce({outbox_etag}, '')), '*'))",
    )

    new_retry_count = f"if({eligible_failed}, add({retry_count}, 1), {retry_count})"
    claim_outbox = merge_request(
        raw_item_uri("TSS_NotificationLogs", OUTBOX_ROW + "?['Id']"),
        "@" + outbox_etag,
        {"Status": "Processing", "RetryCount": "@" + new_retry_count},
    )
    mark_message_processing = merge_request(
        raw_item_uri("TSS_TicketCommunicationMessages", MSG + "?['Id']"),
        "@" + msg_etag,
        {"DeliveryStatus": "Processing", "NotificationLogIdId": "@" + f"{OUTBOX_ROW}?['Id']"},
    )
    mark_message_processing["runAfter"] = {"Claim_outbox": ["Succeeded"]}

    claim_status = "coalesce(outputs('Claim_outbox')?['statusCode'], 0)"
    mark_status = "coalesce(outputs('Mark_message_processing')?['statusCode'], 0)"
    precondition_failed = function("or", f"equals({claim_status}, 412)", f"equals({mark_status}, 412)")

    scope_actions = {
        "Scope_claim": {
            "type": "Scope",
            "actions": branch(
                ("Claim_outbox", claim_outbox),
                ("Mark_message_processing", mark_message_processing),
            ),
            "runAfter": {},
        },
        "Scope_claimed": {
            "type": "Scope", "actions": on_claimed, "runAfter": {"Scope_claim": ["Succeeded"]},
        },
        "Check_claim_failure": {
            **if_action(precondition_failed,
                result_stop("claim_conflict", 409, "Failed", "Failed", "TKT_COMM_CONCURRENCY_CONFLICT"),
                result_stop("claim_uncertain", 504, "Accepted", "Processing", "TKT_COMM_DELIVERY_UNCERTAIN")),
            "runAfter": {"Scope_claim": ["Failed", "TimedOut"]},
        },
    }

    check_etags = if_action(f"not({etags_ok})",
        result_stop("etag_conflict", 409, "Failed", "Failed", "TKT_COMM_CONCURRENCY_CONFLICT"),
        scope_actions)

    check_claim_eligible = if_action(f"not({claim_eligible})",
        {"Check_reconcile_without_provider": {**if_action("equals(triggerBody()?['operation'], 'ReconcileOutbound')",
            result_stop("reconcile_without_provider", 202, "Accepted", "Processing", "TKT_COMM_DELIVERY_UNCERTAIN"),
            result_stop("claim_not_eligible", 409, "Failed", "Failed", "TKT_COMM_CONCURRENCY_CONFLICT")), "runAfter": {}}},
        {"Check_etags": {**check_etags, "runAfter": {}}})

    check_provider_id = if_action(provider_id_present,
        on_reconcile,
        {"Check_claim_eligible": {**check_claim_eligible, "runAfter": {}}})

    check_already_sent = if_action(f"equals({MSG}?['DeliveryStatus'], 'Sent')",
        result_stop("already_sent", 200, "Sent", "Sent"),
        {"Check_provider_id": {**check_provider_id, "runAfter": {}}})

    check_identity_match = if_action(f"not({identity_values_ok})",
        result_stop("outbox_identity_conflict", 409, "Failed", "Failed", "TKT_COMM_CONCURRENCY_CONFLICT"),
        {"Check_already_sent": {**check_already_sent, "runAfter": {}}})

    check_identity = if_action(f"not(equals({OUTBOX_COUNT}, 1))",
        result_stop("outbox_count_conflict", 409, "Failed", "Failed", "TKT_COMM_CONCURRENCY_CONFLICT"),
        {"Check_identity_match": {**check_identity_match, "runAfter": {}}})

    return branch(
        ("Get_outbox", get_outbox_action()),
        ("Check_identity", check_identity),
    )
