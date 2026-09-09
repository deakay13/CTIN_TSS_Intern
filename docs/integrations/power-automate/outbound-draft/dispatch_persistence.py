"""Repair idempotent audit records first, mark Message Sent last.

Keeping the durable provider ID on a nonterminal message allows a later call to
repair a partial SharePoint failure by reading Graph, without another send.
"""
from build_package import SITE, branch, function, literal, get, item_uri, json_body
from dispatch_claim import MSG, OUTBOX_ROW, merge_request, raw_item_uri, odata_string_filter, result_stop
from dispatch_common import THREAD, secure, compose, choose
from dispatch_records import message_read, message_merge, same_message, valid_etag, uncertain_guard

PROOF = "body('Read_graph_message')"
SENT_AT = PROOF + "?['sentDateTime']"


def build_persistence_actions():
    outbox = "body('Get_outbox_for_sent')?['d']"
    thread = "body('Get_thread_for_sent')?['d']"
    message = "body('Get_message_for_sent')?['d']"
    activity_rows = "body('Get_sent_activity')?['d']?['results']"
    activity = f'first({activity_rows})'
    key = f"concat({MSG}?['IdempotencyKey'], ':activity:outbound')"
    summary = "if(equals(triggerBody()?['audience'], 'Customer'), 'Đã gửi email khách hàng', 'Đã gửi email hãng')"
    activity_payload = {'TicketIdId': '@' + MSG + "?['TicketId']?['Id']", 'ActivityType': 'Communication',
        'Content': '@' + summary, 'OccurredAt': '@' + SENT_AT, 'IdempotencyKey': '@' + key,
        'PersistenceState': 'Completed', 'NewValueJson': "@string(outputs('Delivery_audit'))"}
    activity_update = {'Check_existing_activity': uncertain_guard('activity_identity', function('and', valid_etag(activity),
        f"equals({activity}?['TicketId']?['Id'], {MSG}?['TicketId']?['Id'])", f"equals({activity}?['ActivityType'], 'Communication')",
        f"equals({activity}?['IdempotencyKey'], {key})")),
        'Update_sent_activity': merge_request(raw_item_uri('TSS_TicketActivities', activity + "?['Id']"), '@' + activity + "?['__metadata']?['etag']", activity_payload)}
    activity_update = branch(*activity_update.items())
    create_activity = secure({'type': 'OpenApiConnection', 'inputs': {
        'parameters': {'dataset': SITE, 'parameters/method': 'POST', 'parameters/uri': "_api/web/lists/getbytitle('TSS_TicketActivities')/items",
            'parameters/headers': {'Accept': 'application/json;odata=verbose', 'Content-Type': 'application/json;odata=nometadata'},
            'parameters/body': json_body(activity_payload)}, 'retryPolicy': {'type': 'none'},
        'host': {'apiId': '/providers/Microsoft.PowerApps/apis/shared_sharepointonline', 'connectionName': 'shared_sharepointonline', 'operationId': 'HttpRequest'}}})
    def latest(field):
        old = thread + f"?['{field}']"
        return '@' + function('if', f"greater(ticks(coalesce({old}, '0001-01-01T00:00:00Z')), ticks({SENT_AT}))", old, SENT_AT)
    return branch(
        ('Delivery_audit', compose({'messageKey': '@' + MSG + "?['MessageKey']", 'threadKey': '@' + THREAD + "?['ThreadKey']",
            'actorEmail': '@' + f"coalesce({MSG}?['ActorEmail'], '')", 'graphImmutableId': "@variables('ProviderId')", 'deliveryStatus': 'Sent'})),
        ('Get_outbox_for_sent', get(item_uri('TSS_NotificationLogs', OUTBOX_ROW + "?['Id']",
            'Id,EntityKey,IdempotencyKey,TicketId/Id,SourceModule,Channel,ActionType,Status,SentAt', 'TicketId'))),
        ('Check_outbox_for_sent', uncertain_guard('sent_outbox_identity', function('and', valid_etag(outbox),
            f"equals({outbox}?['EntityKey'], {MSG}?['MessageKey'])", f"equals({outbox}?['IdempotencyKey'], {MSG}?['MessageKey'])",
            f"equals({outbox}?['TicketId']?['Id'], {MSG}?['TicketId']?['Id'])", f"equals({outbox}?['SourceModule'], 'TKT')",
            f"equals({outbox}?['Channel'], 'Email')", f"equals({outbox}?['ActionType'], 'SendEmailReply')"))),
        ('Ensure_outbox_sent', choose(f"not(equals({outbox}?['Status'], 'Sent'))", {'Mark_outbox_sent': merge_request(
            raw_item_uri('TSS_NotificationLogs', outbox + "?['Id']"), '@' + outbox + "?['__metadata']?['etag']",
            {'Status': 'Sent', 'SentAt': '@' + SENT_AT, 'LastError': None, 'NextAttemptAt': None})})),
        ('Get_thread_for_sent', get(item_uri('TSS_TicketCommunicationThreads', THREAD + "?['Id']",
            'Id,ThreadKey,TicketId/Id,Status,LastMessageAt,LastOutboundAt', 'TicketId'))),
        ('Check_thread_for_sent', uncertain_guard('sent_thread_identity', function('and', valid_etag(thread),
            f"equals({thread}?['ThreadKey'], {THREAD}?['ThreadKey'])", f"equals({thread}?['TicketId']?['Id'], {MSG}?['TicketId']?['Id'])"))),
        ('Update_thread_sent', merge_request(raw_item_uri('TSS_TicketCommunicationThreads', thread + "?['Id']"),
            '@' + thread + "?['__metadata']?['etag']", {'Status': '@' + f"if(equals({thread}?['Status'], 'Closed'), 'Closed', 'Active')",
                'LastMessageAt': latest('LastMessageAt'), 'LastOutboundAt': latest('LastOutboundAt')})),
        ('Get_sent_activity', get('@' + function('concat', literal("_api/web/lists/getbytitle('TSS_TicketActivities')/items?"
            "$select=Id,TicketId/Id,ActivityType,IdempotencyKey,Content,OccurredAt,PersistenceState&$expand=TicketId&$top=2&$filter="),
            odata_string_filter('IdempotencyKey', key)))),
        ('Check_activity_count', uncertain_guard('activity_count', f'lessOrEquals(length({activity_rows}), 1)')),
        ('Ensure_sent_activity', choose(f'equals(length({activity_rows}), 1)', activity_update, {'Create_sent_activity': create_activity})),
        ('Get_message_for_sent', message_read()),
        ('Check_message_for_sent', uncertain_guard('sent_message_identity', function('and', valid_etag(message), same_message(message),
            f"if(empty({message}?['GraphImmutableId']), equals({message}?['CurrentProviderMessageId'], variables('ProviderId')), equals({message}?['GraphImmutableId'], variables('ProviderId')))"))),
        ('Mark_message_sent', message_merge('Get_message_for_sent', {'DeliveryStatus': 'Sent',
            'GraphImmutableId': "@variables('ProviderId')", 'CurrentProviderMessageId': "@variables('ProviderId')",
            'InternetMessageId': '@' + PROOF + "?['internetMessageId']", 'SentAt': '@' + SENT_AT,
            'NotificationLogIdId': '@' + OUTBOX_ROW + "?['Id']"})),
        *result_stop('delivered', 200, 'Sent', 'Sent').items(),
    )
