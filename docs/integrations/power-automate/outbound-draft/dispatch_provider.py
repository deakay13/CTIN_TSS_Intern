"""Graph draft, durable provider identity, attachment uploads and read-only proof.

Only the newly claimed route can create or send. Every provider mutation disables
automatic retries; 202 alone never establishes a Sent result.
"""
from build_package import branch, function, literal, normalized
from dispatch_claim import MSG
from dispatch_common import secure, compose, variable, choose, each, file_content
from dispatch_records import message_read, message_merge, valid_etag, same_message, uncertain_guard

VARIABLES = {'DispatchRoute': ('string', ''), 'ProviderId': ('string', ''), 'UploadValid': ('boolean', True)}
CHUNK_BYTES = 3 * 1024 * 1024
CHUNK_BASE64 = CHUNK_BYTES // 3 * 4


def graph_request(method, suffix, payload=None):
    uri = '@' + function('concat', literal('https://graph.microsoft.com/v1.0/users/'),
        function('uriComponent', normalized(MSG + "?['FromAddress']")), suffix)
    parameters = {'Uri': uri, 'Method': method, 'ContentType': 'application/json', 'CustomHeader1': 'Prefer: IdType="ImmutableId"'}
    if payload is not None:
        parameters['Body'] = '@string(' + payload + ')'
    inputs = {'parameters': parameters, 'host': {'apiId': '/providers/Microsoft.PowerApps/apis/shared_office365',
        'connectionName': 'shared_office365', 'operationId': 'HttpRequest'}}
    if method != 'GET':
        inputs['retryPolicy'] = {'type': 'none'}
    return secure({'type': 'OpenApiConnection', 'inputs': inputs})


def message_suffix(tail=''):
    return function('concat', literal('/messages/'), "uriComponent(variables('ProviderId'))", literal(tail))


def byte_length(content):
    return f"sub(div(mul(length({content}), 3), 4), if(endsWith({content}, '=='), 2, if(endsWith({content}, '='), 1, 0)))"


def attachment_actions():
    attachment = "items('Upload_attachments')"
    content = "body('Get_attachment_content')?['$content']"
    chunk_index = "items('Upload_chunks')"
    start = f'mul({chunk_index}, {CHUNK_BYTES})'
    chunk_size = f"min({CHUNK_BYTES}, sub({attachment}?['size'], {start}))"
    b64_start = f'mul({chunk_index}, {CHUNK_BASE64})'
    b64_size = f'min({CHUNK_BASE64}, sub(length({content}), {b64_start}))'
    is_last = f"equals(add({start}, {chunk_size}), {attachment}?['size'])"
    upload_url = "body('Create_upload_session')?['uploadUrl']"
    upload_valid = f"and(equals(uriScheme({upload_url}), 'https'), equals(uriHost({upload_url}), 'outlook.office.com'))"
    # Keep the leading-@ Graph property inside a quoted expression argument:
    # the cloud designer rejects it as a literal Compose input key.
    small_payload = function('setProperty', "json('{}')", literal('@odata.type'), literal('#microsoft.graph.fileAttachment'))
    for key, value in [('name', attachment + "?['fileName']"),
                       ('contentType', attachment + "?['contentType']"), ('contentBytes', content)]:
        small_payload = function('setProperty', small_payload, literal(key), value)
    direct = branch(
        ('Small_attachment_payload', compose('@' + small_payload)),
        ('Upload_small_attachment', graph_request('POST', message_suffix('/attachments'), "outputs('Small_attachment_payload')")),
        ('Check_small_attachment', choose("and(equals(outputs('Upload_small_attachment')?['statusCode'], 201), not(empty(body('Upload_small_attachment')?['id'])))",
            no={'Small_upload_invalid': variable('UploadValid', False)})),
    )
    chunks = each(f"if({upload_valid}, range(0, div(add({attachment}?['size'], {CHUNK_BYTES - 1}), {CHUNK_BYTES})), json('[]'))", branch(
        ('Upload_chunk', secure({'type': 'Http', 'operationOptions': 'DisableAsyncPattern', 'inputs': {
            'uri': '@' + upload_url, 'method': 'PUT', 'headers': {'Content-Type': 'application/octet-stream',
                'Content-Length': '@string(' + chunk_size + ')',
                'Content-Range': '@' + function('concat', literal('bytes '), f'string({start})', literal('-'),
                    f'string(sub(add({start}, {chunk_size}), 1))', literal('/'), f"string({attachment}?['size'])")},
            'body': f'@base64ToBinary(substring({content}, {b64_start}, {b64_size}))', 'retryPolicy': {'type': 'none'}}})),
        ('Check_chunk_response', choose(f"equals(outputs('Upload_chunk')?['statusCode'], if({is_last}, 201, 200))",
            no={'Chunk_upload_invalid': variable('UploadValid', False)})),
    ))
    large = branch(
        ('Upload_session_payload', compose({'AttachmentItem': {'attachmentType': 'file',
            'name': '@' + attachment + "?['fileName']", 'size': '@' + attachment + "?['size']", 'contentType': '@' + attachment + "?['contentType']"}})),
        ('Create_upload_session', graph_request('POST', message_suffix('/attachments/createUploadSession'), "outputs('Upload_session_payload')")),
        ('Check_upload_session', choose(upload_valid, no={'Upload_session_invalid': variable('UploadValid', False)})),
        ('Upload_chunks', chunks),
    )
    return each("variables('PreparedAttachments')", branch(
        ('Get_attachment_content', file_content(attachment + "?['path']")),
        ('Check_attachment_bytes', choose(f"equals({byte_length(content)}, {attachment}?['size'])",
            {'Choose_attachment_upload': choose(f"less({attachment}?['size'], 3000000)", direct, large)},
            {'Attachment_bytes_invalid': variable('UploadValid', False)})),
    ))


def build_provider_actions():
    fresh = "body('Get_message_before_draft')?['d']"
    saved = "body('Get_message_before_send')?['d']"
    payload = {'subject': '@' + MSG + "?['Subject']", 'body': {'contentType': 'HTML', 'content': "@outputs('Body_html')"},
        'toRecipients': "@variables('ToGraph')", 'ccRecipients': "@variables('CcGraph')", 'replyTo': "@variables('ReplyGraph')",
        'internetMessageHeaders': [
            {'name': 'x-tss-message-key', 'value': '@' + MSG + "?['MessageKey']"},
            {'name': 'x-tss-correlation-id', 'value': '@' + MSG + "?['CorrelationId']"}]}
    prepare = branch(
        ('Get_message_before_draft', message_read()),
        ('Check_before_draft', uncertain_guard('before_draft', function('and', same_message(fresh, True), valid_etag(fresh),
            f"equals({fresh}?['DeliveryStatus'], 'Processing')", f"empty(trim(coalesce({fresh}?['GraphImmutableId'], '')))" ,
            f"empty(trim(coalesce({fresh}?['CurrentProviderMessageId'], '')))"))),
        ('Draft_payload', compose(payload)),
        ('Create_graph_draft', graph_request('POST', literal('/messages'), "outputs('Draft_payload')")),
        ('Check_created_draft', uncertain_guard('create_draft_result', "and(equals(outputs('Create_graph_draft')?['statusCode'], 201), not(empty(trim(coalesce(body('Create_graph_draft')?['id'], '')))), equals(body('Create_graph_draft')?['isDraft'], true))")),
        ('Remember_provider_id', variable('ProviderId', "@body('Create_graph_draft')?['id']")),
        ('Persist_graph_draft_id', message_merge('Get_message_before_draft', {'GraphImmutableId': "@variables('ProviderId')", 'CurrentProviderMessageId': "@variables('ProviderId')"})),
        ('Upload_attachments', attachment_actions()),
        ('Check_all_uploads', uncertain_guard('upload_result', "variables('UploadValid')")),
        ('Get_message_before_send', message_read()),
        ('Check_before_send', uncertain_guard('before_send', function('and', same_message(saved, True),
            f"equals({saved}?['DeliveryStatus'], 'Processing')", f"equals({saved}?['GraphImmutableId'], variables('ProviderId'))",
            f"equals({saved}?['CurrentProviderMessageId'], variables('ProviderId'))"))),
    )
    new_dispatch = branch(
        ('Prepare_graph_draft', {'type': 'Scope', 'actions': prepare}),
        ('Send_graph_draft', graph_request('POST', message_suffix('/send'))),
    )
    return branch(
        ('Load_existing_provider_id', variable('ProviderId', '@' + function('if',
            f"not(empty(trim(coalesce({MSG}?['GraphImmutableId'], ''))))", MSG + "?['GraphImmutableId']", f"coalesce({MSG}?['CurrentProviderMessageId'], '')"))),
        ('Dispatch_new_claim', choose("equals(variables('DispatchRoute'), 'claimed')", new_dispatch)),
    )


def build_proof_actions():
    proof = "body('Read_graph_message')"
    header_filters = []
    for name, header in [('Message', 'x-tss-message-key'), ('Correlation', 'x-tss-correlation-id')]:
        header_filters.append(('Filter_' + name + '_header', secure({'type': 'Query', 'inputs': {
            'from': '@' + f"coalesce({proof}?['internetMessageHeaders'], json('[]'))",
            'where': f"@equals(toLower(coalesce(item()?['name'], '')), '{header}')"}})))
    return branch(
        ('Check_provider_id_available', uncertain_guard('provider_id_missing', "not(empty(trim(variables('ProviderId'))))")),
        ('Read_graph_message', graph_request('GET', message_suffix('?$select=id,isDraft,sentDateTime,internetMessageId,parentFolderId,internetMessageHeaders'))),
        ('Read_sent_folder', graph_request('GET', literal('/mailFolders/sentitems?$select=id'))),
        *header_filters,
        ('Check_provider_proof', uncertain_guard('provider_proof', function('and',
            f"equals({proof}?['id'], variables('ProviderId'))", f"equals({proof}?['isDraft'], false)",
            "not(empty(body('Read_sent_folder')?['id']))", f"equals({proof}?['parentFolderId'], body('Read_sent_folder')?['id'])",
            f"not(empty({proof}?['sentDateTime']))", f"not(empty({proof}?['internetMessageId']))",
            "equals(length(body('Filter_Message_header')), 1)", "equals(length(body('Filter_Correlation_header')), 1)",
            f"equals(first(body('Filter_Message_header'))?['value'], {MSG}?['MessageKey'])",
            f"equals(first(body('Filter_Correlation_header'))?['value'], {MSG}?['CorrelationId'])"))),
    )
