"""Conditional record reads/writes shared by provider and reconciliation stages."""
from build_package import get, item_uri, function
from dispatch_claim import MSG, merge_request, raw_item_uri
from dispatch_common import choose
from dispatch_claim import result_stop

MESSAGE_SELECT = ('Id,MessageKey,IdempotencyKey,CorrelationId,ThreadId/Id,TicketId/Id,NotificationLogId/Id,'
    'DeliveryStatus,GraphImmutableId,CurrentProviderMessageId,InternetMessageId,SentAt,FromAddress,Subject,'
    'ToRecipientsJson,CcRecipientsJson,ReplyToJson,BodyContentUrl,AttachmentsJson,ArchiveStatus')


def message_read():
    return get(item_uri('TSS_TicketCommunicationMessages', MSG + "?['Id']", MESSAGE_SELECT, 'ThreadId,TicketId,NotificationLogId'))


def valid_etag(row):
    etag = row + "?['__metadata']?['etag']"
    return f"and(not(empty(trim(coalesce({etag}, '')))), not(equals(trim(coalesce({etag}, '')), '*')))"


def same_message(row, content=False):
    fields = ['MessageKey', 'IdempotencyKey', 'CorrelationId']
    if content:
        fields += ['FromAddress', 'Subject', 'ToRecipientsJson', 'CcRecipientsJson', 'ReplyToJson',
            'BodyContentUrl', 'AttachmentsJson', 'ArchiveStatus']
    return function('and', *[f"equals({row}?['{field}'], {MSG}?['{field}'])" for field in fields],
        *[f"equals({row}?['{field}']?['Id'], {MSG}?['{field}']?['Id'])" for field in ['ThreadId', 'TicketId']])


def message_merge(read_name, payload):
    row = f"body('{read_name}')?['d']"
    return merge_request(raw_item_uri('TSS_TicketCommunicationMessages', MSG + "?['Id']"),
        '@' + row + "?['__metadata']?['etag']", payload)


def uncertain_guard(name, expression):
    return choose(expression, no=result_stop(name, 504, 'Accepted', 'Processing', 'TKT_COMM_DELIVERY_UNCERTAIN'))
