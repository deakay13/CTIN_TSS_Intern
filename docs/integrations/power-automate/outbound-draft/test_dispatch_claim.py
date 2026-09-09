import copy
import json
import unittest

from dispatch_claim import build_claim_actions, result_stop
from test_wdl_runtime import run_graph

CLAIMED_MARKER = "Compose_claimed_marker"
RECONCILE_MARKER = "Compose_reconcile_marker"
CLAIM_OUTBOX = "Claim_outbox"
MARK_MESSAGE = "Mark_message_processing"

ON_CLAIMED = {CLAIMED_MARKER: {"type": "Compose", "inputs": "claimed", "runAfter": {}}}
ON_RECONCILE = {RECONCILE_MARKER: {"type": "Compose", "inputs": "reconcile", "runAfter": {}}}


def trigger_body(**overrides):
    body = {
        "contractVersion": "1.0",
        "idempotencyKey": "idem-1",
        "messageKey": "msg-1",
        "correlationId": "corr-1",
        "threadKey": "thread-1",
        "operation": "SendOutbound",
        "audience": "Customer",
    }
    body.update(overrides)
    return body


def message(**overrides):
    msg = {
        "__metadata": {"etag": '"1"'},
        "Id": 10,
        "MessageKey": "msg-1",
        "IdempotencyKey": "idem-1",
        "CorrelationId": "corr-1",
        "TicketId": {"Id": 5},
        "DeliveryStatus": "Pending",
        "NotificationLogId": {"Id": 0},
        "GraphImmutableId": "",
        "CurrentProviderMessageId": "",
    }
    msg.update(overrides)
    return msg


def outbox(**overrides):
    row = {
        "__metadata": {"etag": '"2"'},
        "Id": 20,
        "EntityKey": "msg-1",
        "IdempotencyKey": "msg-1",
        "TicketId": {"Id": 5},
        "SourceModule": "TKT",
        "Channel": "Email",
        "ActionType": "SendEmailReply",
        "Status": "Pending",
        "RetryCount": 0,
        "MaxRetries": 3,
    }
    row.update(overrides)
    return row


def run(msg, outbox_rows, trigger, extra_mocks=None, mock_state=None):
    actions = build_claim_actions(ON_CLAIMED, ON_RECONCILE)
    seed_outputs = {"Get_message": {"statusCode": 200, "body": {"d": {"results": [msg]}}}}
    mocks = {
        "Get_outbox": {"statusCode": 200, "body": {"d": {"results": outbox_rows}}},
        CLAIM_OUTBOX: {"statusCode": 200, "body": {}},
        MARK_MESSAGE: {"statusCode": 200, "body": {}},
    }
    if extra_mocks:
        mocks.update(extra_mocks)
    return run_graph(actions, trigger, mocks, seed_outputs, mock_state=mock_state)


def next_etag(value):
    if not isinstance(value, str) or not value.startswith('"') or not value.endswith('"'):
        raise AssertionError(f"unsupported ETag payload {value!r}")
    inner = value[1:-1]
    if not inner.isdigit():
        raise AssertionError(f"non-numeric ETag payload {value!r}")
    return f'"{int(inner) + 1}"'


def atomic_merge_mock():
    def _mock(action_name, request, state):
        params = request.get("parameters", {})
        if params.get("parameters/method") != "POST":
            return {"statusCode": 200, "body": {}}
        if params.get("parameters/headers", {}).get("X-HTTP-Method") != "MERGE":
            return {"statusCode": 200, "body": {}}

        headers = params.get("parameters/headers", {})
        match = headers.get("IF-MATCH")
        uri = params.get("parameters/uri")
        if match == "*" or match is None:
            return {"statusCode": 412, "body": {}}
        if uri not in state:
            state[uri] = match
        elif state[uri] != match:
            return {"statusCode": 412, "body": {}}
        state[uri] = next_etag(match)
        return {"statusCode": 200, "body": {}}

    return _mock


def find_action(actions, target):
    for name, action in actions.items():
        if name == target:
            return action
        if not isinstance(action, dict):
            continue
        if action.get("type") == "Scope":
            found = find_action(action.get("actions", {}), target)
            if found:
                return found
        if action.get("type") == "If":
            found = find_action(action.get("actions", {}), target)
            if found:
                return found
            found = find_action(action.get("else", {}).get("actions", {}), target)
            if found:
                return found
    return None


class BuildClaimActionsGraphTest(unittest.TestCase):
    def test_dependency_and_scope_wiring(self):
        actions = build_claim_actions(ON_CLAIMED, ON_RECONCILE)
        self.assertIn("Get_outbox", actions)
        self.assertIn("Check_identity", actions)
        self.assertEqual(actions["Get_outbox"]["runAfter"], {})
        self.assertEqual(actions["Check_identity"]["runAfter"], {"Get_outbox": ["Succeeded"]})

    def test_caller_dictionaries_unchanged_across_builds(self):
        before_claimed = copy.deepcopy(ON_CLAIMED)
        before_reconcile = copy.deepcopy(ON_RECONCILE)
        build_claim_actions(ON_CLAIMED, ON_RECONCILE)
        build_claim_actions(ON_CLAIMED, ON_RECONCILE)
        self.assertEqual(ON_CLAIMED, before_claimed)
        self.assertEqual(ON_RECONCILE, before_reconcile)

    def test_rejects_empty_action_dicts(self):
        with self.assertRaises(ValueError):
            build_claim_actions({}, ON_RECONCILE)
        with self.assertRaises(ValueError):
            build_claim_actions(ON_CLAIMED, {})


class ResultStopTest(unittest.TestCase):
    def test_response_before_terminate_and_body_shape(self):
        actions = result_stop("x", 409, "Failed", "Failed", "TKT_COMM_CONCURRENCY_CONFLICT")
        self.assertEqual(actions["Response_x"]["runAfter"], {})
        self.assertEqual(actions["Terminate_x"]["runAfter"], {"Response_x": ["Succeeded"]})
        body = actions["Response_x"]["inputs"]["body"]
        self.assertEqual(set(body), {
            "contractVersion", "idempotencyKey", "messageKey", "correlationId", "outcome",
            "deliveryStatus", "safeErrorCode",
        })
        self.assertEqual(body["contractVersion"], "1.0")

    def test_no_safe_error_code_when_not_provided(self):
        actions = result_stop("ok", 200, "Sent", "Sent")
        body = actions["Response_ok"]["inputs"]["body"]
        self.assertNotIn("safeErrorCode", body)

    def test_rejects_unknown_safe_error_code(self):
        with self.assertRaises(ValueError):
            result_stop("x", 409, "Failed", "Failed", "NOT_A_REAL_CODE")


class ClaimGraphExecutionTest(unittest.TestCase):
    def assert_response_identifiers(self, response, body):
        self.assertEqual(response["body"]["idempotencyKey"], body["idempotencyKey"])
        self.assertEqual(response["body"]["messageKey"], body["messageKey"])
        self.assertEqual(response["body"]["correlationId"], body["correlationId"])

    def assert_conflict_response(self, response, body):
        self.assertEqual(response["statusCode"], 409)
        self.assertEqual(response["body"]["safeErrorCode"], "TKT_COMM_CONCURRENCY_CONFLICT")
        self.assert_response_identifiers(response, body)

    def assert_uncertain_response(self, response, body):
        self.assertEqual(response["statusCode"], 504)
        self.assertEqual(response["body"]["outcome"], "Accepted")
        self.assertEqual(response["body"]["deliveryStatus"], "Processing")
        self.assertEqual(response["body"]["safeErrorCode"], "TKT_COMM_DELIVERY_UNCERTAIN")
        self.assert_response_identifiers(response, body)

    def test_sent_message_is_terminal_duplicate(self):
        response, _ = run(message(DeliveryStatus="Sent"), [outbox()], trigger_body())
        self.assertEqual(response["statusCode"], 200)
        self.assertEqual(response["body"]["outcome"], "Sent")
        self.assertEqual(response["body"]["deliveryStatus"], "Sent")
        self.assert_response_identifiers(response, trigger_body())

    def test_actions_keep_retry_policy_and_secure_data(self):
        actions = build_claim_actions(ON_CLAIMED, ON_RECONCILE)
        claim = find_action(actions, CLAIM_OUTBOX)
        mark = find_action(actions, MARK_MESSAGE)
        self.assertEqual(claim["inputs"]["retryPolicy"]["type"], "none")
        self.assertEqual(mark["inputs"]["retryPolicy"]["type"], "none")
        self.assertEqual(claim["runtimeConfiguration"]["secureData"]["properties"], ["inputs", "outputs"])
        self.assertEqual(mark["runtimeConfiguration"]["secureData"]["properties"], ["inputs", "outputs"])

    def test_pending_success_claims_and_writes_real_payloads(self):
        response, results = run(
            message(DeliveryStatus="Pending"),
            [outbox(Status="Pending")],
            trigger_body(),
            extra_mocks={
                CLAIM_OUTBOX: {"statusCode": 200, "body": {}},
                MARK_MESSAGE: {"statusCode": 200, "body": {}},
            },
        )
        self.assertIsNone(response)
        self.assertEqual(results[CLAIMED_MARKER]["status"], "Succeeded")
        self.assertNotIn(RECONCILE_MARKER, results)

        claim_request = results[CLAIM_OUTBOX]["request"]["parameters"]
        mark_request = results[MARK_MESSAGE]["request"]["parameters"]
        self.assertEqual(
            claim_request["parameters/uri"],
            "_api/web/lists/getbytitle('TSS_NotificationLogs')/items(20)",
        )
        self.assertEqual(
            mark_request["parameters/uri"],
            "_api/web/lists/getbytitle('TSS_TicketCommunicationMessages')/items(10)",
        )
        self.assertEqual(claim_request["parameters/headers"]["IF-MATCH"], '"2"')
        self.assertEqual(mark_request["parameters/headers"]["IF-MATCH"], '"1"')
        self.assertNotEqual(claim_request["parameters/headers"]["IF-MATCH"], "*")
        self.assertNotEqual(mark_request["parameters/headers"]["IF-MATCH"], "*")
        self.assertNotEqual(claim_request["parameters/headers"]["IF-MATCH"], mark_request["parameters/headers"]["IF-MATCH"])
        self.assertIsInstance(claim_request["parameters/body"], str)
        self.assertIsInstance(mark_request["parameters/body"], str)
        claim_payload = json.loads(claim_request["parameters/body"])
        mark_payload = json.loads(mark_request["parameters/body"])
        self.assertEqual(claim_payload["Status"], "Processing")
        self.assertEqual(claim_payload["RetryCount"], 0)
        self.assertEqual(mark_payload["DeliveryStatus"], "Processing")
        self.assertIsInstance(mark_payload["NotificationLogIdId"], int)
        self.assertEqual(mark_payload["NotificationLogIdId"], 20)

    def test_whitespace_provider_ids_do_not_reconcile(self):
        response, results = run(
            message(DeliveryStatus="Pending", GraphImmutableId="   ", CurrentProviderMessageId="   "),
            [outbox(Status="Pending")],
            trigger_body(),
        )
        self.assertIsNone(response)
        self.assertEqual(results[CLAIMED_MARKER]["status"], "Succeeded")

    def test_existing_graph_immutable_id_routes_to_reconcile(self):
        response, results = run(
            message(DeliveryStatus="Processing", GraphImmutableId="AAA=="), [outbox(Status="Processing")], trigger_body(),
        )
        self.assertIsNone(response)
        self.assertEqual(results[RECONCILE_MARKER]["status"], "Succeeded")
        self.assertNotIn(CLAIMED_MARKER, results)

    def test_existing_current_provider_message_id_routes_to_reconcile_even_if_failed(self):
        response, results = run(
            message(DeliveryStatus="Failed", CurrentProviderMessageId="prov-1"), [outbox(Status="Failed")], trigger_body(),
        )
        self.assertIsNone(response)
        self.assertEqual(results[RECONCILE_MARKER]["status"], "Succeeded")
        self.assertNotIn(CLAIMED_MARKER, results)

    def test_failed_retry_eligible_increments_retry_count(self):
        response, results = run(
            message(DeliveryStatus="Failed"),
            [outbox(Status="Failed", RetryCount=1, MaxRetries=3)],
            trigger_body(operation="RetryOutbound"),
            extra_mocks={
                CLAIM_OUTBOX: {"statusCode": 200, "body": {}},
                MARK_MESSAGE: {"statusCode": 200, "body": {}},
            },
        )
        self.assertIsNone(response)
        self.assertEqual(results[CLAIMED_MARKER]["status"], "Succeeded")
        self.assertEqual(json.loads(results[CLAIM_OUTBOX]["request"]["parameters"]["parameters/body"])["RetryCount"], 2)

    def test_failed_retries_exhausted_is_conflict(self):
        response, _ = run(
            message(DeliveryStatus="Failed"),
            [outbox(Status="Failed", RetryCount=3, MaxRetries=3)],
            trigger_body(operation="RetryOutbound"),
        )
        self.assert_conflict_response(response, trigger_body(operation="RetryOutbound"))

    def test_send_outbound_on_failed_message_is_conflict(self):
        response, _ = run(
            message(DeliveryStatus="Failed"),
            [outbox(Status="Failed", RetryCount=0, MaxRetries=3)],
            trigger_body(operation="SendOutbound"),
        )
        self.assert_conflict_response(response, trigger_body(operation="SendOutbound"))

    def test_admission_matrix_state_mismatches(self):
        trigger = trigger_body()
        for msg_status, out_status in (
            ("DeadLetter", "Pending"),
            ("Received", "Pending"),
            ("Pending", "Sent"),
        ):
            with self.subTest(msg_status=msg_status, out_status=out_status):
                response, _ = run(message(DeliveryStatus=msg_status), [outbox(Status=out_status)], trigger)
                self.assert_conflict_response(response, trigger)

    def test_contract_identity_mismatch_and_whitespace_rejections(self):
        matrix = [
            trigger_body(messageKey=" msg-1"),
            trigger_body(messageKey="msg-1 "),
            trigger_body(idempotencyKey=" idem-1"),
            trigger_body(idempotencyKey="idem-1 "),
            trigger_body(correlationId=" corr-1"),
            trigger_body(correlationId="corr-1 "),
        ]
        for body in matrix:
            with self.subTest(body=body):
                response, _ = run(message(DeliveryStatus="Pending"), [outbox(Status="Pending")], body)
                self.assert_conflict_response(response, body)

        for body in (
            message(DeliveryStatus="Pending", MessageKey="other-1"),
            message(DeliveryStatus="Pending", IdempotencyKey="other-1"),
            message(DeliveryStatus="Pending", CorrelationId="other-1"),
        ):
            with self.subTest(body=body):
                response, _ = run(body, [outbox(Status="Pending")], trigger_body())
                self.assert_conflict_response(response, trigger_body())

    def test_admission_matrix_exact_outbox_count(self):
        trigger = trigger_body()
        with self.subTest(outbox_rows="none"):
            response, results = run(message(DeliveryStatus="Pending"), [], trigger)
            self.assert_conflict_response(response, trigger)
            self.assertNotIn(CLAIM_OUTBOX, results)
            self.assertNotIn(MARK_MESSAGE, results)
            self.assertNotIn(CLAIMED_MARKER, results)
        with self.subTest(outbox_rows="two"):
            response, results = run(
                message(DeliveryStatus="Pending"),
                [outbox(), outbox(Id=21, __metadata={"etag": '"3"'})],
                trigger,
            )
            self.assert_conflict_response(response, trigger)
            self.assertNotIn(CLAIM_OUTBOX, results)
            self.assertNotIn(MARK_MESSAGE, results)
            self.assertNotIn(CLAIMED_MARKER, results)

    def test_admission_identity_contract_rejections(self):
        trigger = trigger_body()
        response, _ = run(
            message(DeliveryStatus="Pending", NotificationLogId={"Id": 999}),
            [outbox(Status="Pending")],
            trigger,
        )
        self.assert_conflict_response(response, trigger)
        response, _ = run(
            message(DeliveryStatus="Pending"),
            [outbox(Status="Pending", EntityKey="wrong-key")],
            trigger,
        )
        self.assert_conflict_response(response, trigger)

    def test_processing_without_provider_id_rejects_claim(self):
        response, results = run(
            message(DeliveryStatus="Processing", GraphImmutableId="", CurrentProviderMessageId=""),
            [outbox(Status="Processing")],
            trigger_body(),
        )
        self.assert_conflict_response(response, trigger_body())
        self.assertNotIn(RECONCILE_MARKER, results)
        self.assertNotIn(CLAIMED_MARKER, results)

    def test_outbox_contract_mismatch_matrix(self):
        trigger = trigger_body()
        for overrides in (
            {"TicketId": {"Id": 999}},
            {"SourceModule": "BAD"},
            {"Channel": "SMS"},
            {"ActionType": "BadAction"},
            {"IdempotencyKey": "wrong-idem"},
        ):
            with self.subTest(overrides=overrides):
                response, _ = run(message(DeliveryStatus="Pending"), [outbox(Status="Pending", **overrides)], trigger)
                self.assert_conflict_response(response, trigger)

    def test_etag_contract_matrix(self):
        for source, etag in (
            ("message", ""),
            ("message", "   "),
            ("message", "*"),
            ("message", None),
            ("outbox", ""),
            ("outbox", "   "),
            ("outbox", "*"),
            ("outbox", None),
        ):
            with self.subTest(source=source, etag=etag):
                msg = message(DeliveryStatus="Pending")
                row = outbox(Status="Pending")
                if source == "message":
                    msg["__metadata"] = {} if etag is None else {"etag": etag}
                else:
                    row["__metadata"] = {} if etag is None else {"etag": etag}
                response, _ = run(msg, [row], trigger_body())
                self.assert_conflict_response(response, trigger_body())

    def test_first_write_412_conflict_prevents_second_write(self):
        response, results = run(
            message(DeliveryStatus="Pending"),
            [outbox(Status="Pending")],
            trigger_body(),
            extra_mocks={
                CLAIM_OUTBOX: {"statusCode": 412, "body": {}},
                MARK_MESSAGE: {"statusCode": 200, "body": {}},
            },
        )
        self.assert_conflict_response(response, trigger_body())
        self.assertEqual(results[MARK_MESSAGE], {"status": "Skipped"})
        self.assertNotIn(CLAIMED_MARKER, results)

    def test_second_write_412_conflict_has_no_claimed_marker(self):
        response, second_results = run(
            message(DeliveryStatus="Pending"),
            [outbox(Status="Pending")],
            trigger_body(),
            extra_mocks={
                CLAIM_OUTBOX: {"statusCode": 200, "body": {}},
                MARK_MESSAGE: {"statusCode": 412, "body": {}},
            },
        )
        self.assertEqual(response["statusCode"], 409)
        self.assertEqual(response["body"]["safeErrorCode"], "TKT_COMM_CONCURRENCY_CONFLICT")
        self.assertIn(MARK_MESSAGE, second_results)
        self.assertNotIn(CLAIMED_MARKER, second_results)

    def test_first_or_second_write_timeout_returns_accepted_processing(self):
        response, first_results = run(
            message(DeliveryStatus="Pending"),
            [outbox(Status="Pending")],
            trigger_body(),
            extra_mocks={CLAIM_OUTBOX: {"timeout": True}},
        )
        self.assert_uncertain_response(response, trigger_body())
        self.assertNotIn(CLAIMED_MARKER, first_results)
        self.assertEqual(first_results[MARK_MESSAGE], {"status": "Skipped"})

        response, second_results = run(
            message(DeliveryStatus="Pending"),
            [outbox(Status="Pending")],
            trigger_body(),
            extra_mocks={
                CLAIM_OUTBOX: {"statusCode": 200, "body": {}},
                MARK_MESSAGE: {"timeout": True},
            },
        )
        self.assert_uncertain_response(response, trigger_body())
        self.assertNotIn(CLAIMED_MARKER, second_results)
        self.assertIn(MARK_MESSAGE, second_results)

    def test_first_or_second_write_500_returns_accepted_processing(self):
        response, first_results = run(
            message(DeliveryStatus="Pending"),
            [outbox(Status="Pending")],
            trigger_body(),
            extra_mocks={CLAIM_OUTBOX: {"statusCode": 500, "body": {}}},
        )
        self.assert_uncertain_response(response, trigger_body())
        self.assertNotIn(CLAIMED_MARKER, first_results)
        self.assertEqual(first_results[MARK_MESSAGE], {"status": "Skipped"})

        response, second_results = run(
            message(DeliveryStatus="Pending"),
            [outbox(Status="Pending")],
            trigger_body(),
            extra_mocks={
                CLAIM_OUTBOX: {"statusCode": 200, "body": {}},
                MARK_MESSAGE: {"statusCode": 500, "body": {}},
            },
        )
        self.assert_uncertain_response(response, trigger_body())
        self.assertNotIn(CLAIMED_MARKER, second_results)
        self.assertIn(MARK_MESSAGE, second_results)

    def test_concurrent_requests_same_baseline_one_claim_wins(self):
        shared_state = {}
        atomic = atomic_merge_mock()
        shared_mocks = {CLAIM_OUTBOX: atomic, MARK_MESSAGE: atomic}
        msg = message(DeliveryStatus="Pending")
        row = outbox(Status="Pending")

        first_response, first_results = run(msg, [row], trigger_body(), extra_mocks=shared_mocks, mock_state=shared_state)
        second_response, second_results = run(msg, [row], trigger_body(), extra_mocks=shared_mocks, mock_state=shared_state)

        self.assertIsNone(first_response)
        self.assertEqual(first_results[CLAIMED_MARKER]["status"], "Succeeded")
        self.assertEqual(second_response["statusCode"], 409)
        self.assertEqual(second_response["body"]["safeErrorCode"], "TKT_COMM_CONCURRENCY_CONFLICT")
        self.assertEqual(second_results[MARK_MESSAGE], {"status": "Skipped"})


if __name__ == "__main__":
    unittest.main()
