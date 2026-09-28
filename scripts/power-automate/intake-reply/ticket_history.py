"""Ticket history branch. Never writes TSS_Tickets or SLA state."""
from flow_actions import (SITE, ARCHIVE, chain, compose, setvar, append, condition,
                          guard, connector, http, items, odata_eq, complete, loop, post, patch)

THREADS = 'TSS_TicketCommunicationThreads'
MESSAGES = 'TSS_TicketCommunicationMessages'


def build_ticket_history():
    thread = "variables('Thread')"
    message = "variables('TicketMessage')"
    ticket = "body('Read_Ticket')"
    closed = "equals(toLower(body('Read_Ticket_Final')?['Status']),'closed')"
    # Customer thread key matches the application's own openCustomer contract.
    new_thread = post(THREADS, {
        'Title': "@outputs('Customer_Thread_Key')", 'ThreadKey': "@outputs('Customer_Thread_Key')",
        'TicketIdId': "@variables('TicketId')", 'Audience': 'Customer',
        'SenderMailbox': 'flow.erp@ctin.vn', 'Status': 'Draft', 'HasNewInbound': False,
        'IdempotencyKey': "@outputs('Customer_Thread_Key')",
    })
    create_message = post(MESSAGES, {
        'Title': "@outputs('New_Message_Key')", 'MessageKey': "@outputs('New_Message_Key')",
        'ThreadIdId': "@variables('Thread')?['Id']", 'TicketIdId': "@variables('TicketId')",
        'Direction': 'Inbound', 'FromAddress': "@toLower(trim(triggerBody()?['from']))",
        'ToRecipientsJson': "@string(body('Select_To'))", 'CcRecipientsJson': "@string(body('Select_Cc'))",
        'ReplyToJson': '[]', 'Subject': "@outputs('Email_Subject')",
        'BodyPreview': "@substring(coalesce(triggerBody()?['bodyPreview'],triggerBody()?['body'],''),0,min(1000,length(coalesce(triggerBody()?['bodyPreview'],triggerBody()?['body'],''))))",
        'ArchiveStatus': 'Pending', 'ArchiveRetryCount': 0, 'DeliveryStatus': 'Received',
        'InternetMessageId': "@triggerBody()?['internetMessageId']", 'CurrentProviderMessageId': "@triggerBody()?['id']",
        'ReceivedAt': "@triggerBody()?['receivedDateTime']", 'CorrelationId': "@workflow()?['run']?['name']",
        'IdempotencyKey': "@outputs('Email_Key')", 'ReferencesJson': '[]',
    })
    recipient_actions = {}
    for label, field in [('To', 'toRecipients'), ('Cc', 'ccRecipients')]:
        recipient_actions['Filter_' + label] = dict(type='Query', inputs={
            'from': f"@split(coalesce(triggerBody()?['{field}'],''),';')",
            'where': '@not(empty(trim(item())))'})
        recipient_actions['Select_' + label] = dict(type='Select', inputs={
            'from': f"@body('Filter_{label}')",
            'select': {'address': '@toLower(trim(item()))', 'source': 'InboundCarryForward'}})
    # Physical file names use a stable ordinal, not untrusted attachment names.
    # Original names remain in metadata; extension/size checks happen before reserve.
    folder = "concat('" + ARCHIVE + "/',outputs('Archive_Path'))"
    server_folder = "concat('/sites/ho-tro-ky-thuat/'," + folder + ")"
    folder_literal = "@{concat('/'," + folder + ")}"
    def save_file(label, name, content):
        expected = name[1:] if name.startswith('@') else "'" + name + "'"
        return chain(**{
            'Find_' + label: {'type': 'Query', 'inputs': {
                'from': "@body('List_Archive_Files')?['value']", 'where': "@equals(item()?['Name']," + expected + ")"}},
            'Ensure_' + label: condition("@empty(body('Find_" + label + "'))", {
                'Upload_' + label: connector('CreateFile', {'dataset': SITE, 'folderPath': folder_literal, 'name': name, 'body': content})}),
        })
    attachment_loop = loop("@range(0,length(coalesce(triggerBody()?['attachments'],json('[]'))))", chain(
        Current_Attachment=compose("@triggerBody()?['attachments'][items('Archive_Attachments')]"),
        Attachment_File_Name=compose("@concat('attachment-',string(items('Archive_Attachments')),'.',toLower(last(split(outputs('Current_Attachment')?['name'],'.'))))"),
        **save_file('Attachment', "@outputs('Attachment_File_Name')", "@base64ToBinary(outputs('Current_Attachment')?['contentBytes'])"),
        Remember_Attachment=append('ArchivedAttachments', {
            'attachmentKey': "@concat(variables('TicketMessage')?['MessageKey'],'-',string(items('Archive_Attachments')))",
            'fileName': "@outputs('Current_Attachment')?['name']", 'size': "@int(outputs('Current_Attachment')?['size'])",
            'contentType': "@coalesce(outputs('Current_Attachment')?['contentType'],'application/octet-stream')",
            'url': "@concat('https://ctinhn.sharepoint.com'," + server_folder + ", '/',outputs('Attachment_File_Name'))",
            'archiveStatus': 'Succeeded',
        }),
    ))
    archive_actions = chain(
        Check_Archive_Folder=http('GET', "_api/web/GetFolderByServerRelativePath(decodedUrl='@{" + server_folder + "}')?$select=Exists"),
        Ensure_Archive_Folder=condition("@equals(outputs('Check_Archive_Folder')?['statusCode'],404)", {
            'Create_Archive_Folder': connector('CreateNewFolder', {'dataset': SITE, 'table': ARCHIVE, 'parameters/path': "@outputs('Archive_Path')"})}, {
            'Check_Folder_Access': guard("@equals(outputs('Check_Archive_Folder')?['statusCode'],200)", 'ARCHIVE_FOLDER_ACCESS')}),
        List_Archive_Files=http('GET', "_api/web/GetFolderByServerRelativePath(decodedUrl='@{" + server_folder + "}')/Files?$select=Name,Length&$top=500"),
        Check_Archive_Files_Complete=guard('@' + complete('List_Archive_Files'), 'ARCHIVE_FILES_INCOMPLETE'),
        Export_Original_Email=connector('ExportEmail_V2', {'messageId': "@triggerBody()?['id']"}, outlook=True),
        **save_file('Original_Email', 'original.eml', "@body('Export_Original_Email')"),
            # Escaping all markup is deliberately conservative; no remote images/scripts execute.
        **save_file('Body', 'body.html', "@concat('<html><meta charset=\"utf-8\"><body><pre>',replace(replace(replace(coalesce(triggerBody()?['body'],''),'&','&amp;'),'<','&lt;'),'>','&gt;'),'</pre></body></html>')"),
        Archive_Attachments=attachment_loop,
        Complete_Archive=patch(MESSAGES, message + "?['Id']", {
            'ArchiveStatus': 'Succeeded', 'ArchiveLastError': None,
            'OriginalEmlUrl': {'Url': "@concat('https://ctinhn.sharepoint.com'," + server_folder + ",'/original.eml')", 'Description': 'Original email'},
            'BodyContentUrl': {'Url': "@concat('https://ctinhn.sharepoint.com'," + server_folder + ",'/body.html')", 'Description': 'Escaped email body'},
            'AttachmentsJson': "@string(variables('ArchivedAttachments'))",
        }),
    )
    archive_actions['Ensure_Archive_Folder']['runAfter'] = {'Check_Archive_Folder': ['Succeeded', 'Failed']}
    archive_scope = {'type': 'Scope', 'actions': archive_actions}
    failure_scope = {'type': 'Scope', 'actions': chain(
        Mark_Archive_Failed=patch(MESSAGES, message + "?['Id']", {
            'ArchiveStatus': 'Failed', 'ArchiveLastError': 'TKT_COMM_ARCHIVE_WARNING',
            'ArchiveRetryCount': "@add(int(coalesce(variables('TicketMessage')?['ArchiveRetryCount'],0)),1)"}),
        Stop_Archive_Failure=guard('@false', 'ARCHIVE_FAILED'),
    )}
    actions = chain(
        Read_Ticket=http('GET', "_api/web/lists/getByTitle('TSS_Tickets')/items(@{variables('TicketId')})?$select=Id,TicketCode,Status"),
        Customer_Thread_Key=compose("@concat('TKT-',string(variables('TicketId')),'-CUSTOMER')"),
        Find_Customer_Thread=items(THREADS, 'Id,ThreadKey,TicketId/Id,Audience,Status',
            "concat('TicketIdId eq ',string(variables('TicketId')),' and Audience eq ',decodeUriComponent('%27'),'Customer',decodeUriComponent('%27'))",
            top=2, expand='TicketId'),
        Check_Thread_Unique=guard("@and(" + complete('Find_Customer_Thread') + ",lessOrEquals(length(body('Find_Customer_Thread')?['value']),1))", 'THREAD_AMBIGUOUS'),
        Ensure_Thread=condition("@equals(length(body('Find_Customer_Thread')?['value']),0)", chain(
            Create_Customer_Thread=new_thread,
            Use_New_Thread=setvar('Thread', "@body('Create_Customer_Thread')"),
        ), {'Use_Existing_Thread': setvar('Thread', "@first(body('Find_Customer_Thread')?['value'])")}),
        **recipient_actions,
        Find_Ticket_Message=items(MESSAGES, 'Id,MessageKey,TicketId/Id,ThreadId/Id,ArchiveStatus,ArchiveRetryCount',
            odata_eq('IdempotencyKey', "outputs('Email_Key')"), top=2, expand='TicketId,ThreadId'),
        Check_Message_Unique=guard("@and(" + complete('Find_Ticket_Message') + ",lessOrEquals(length(body('Find_Ticket_Message')?['value']),1))", 'MESSAGE_AMBIGUOUS'),
        Reserve_Message=condition("@equals(length(body('Find_Ticket_Message')?['value']),0)", chain(
            New_Message_Key=compose("@concat('INTMAIL-',guid())"),
            Create_Ticket_Message=create_message,
            Use_New_Message=setvar('TicketMessage', "@body('Create_Ticket_Message')"),
        ), chain(
            Verify_Existing_Message_Route=guard("@and(equals(first(body('Find_Ticket_Message')?['value'])?['TicketId']?['Id'],variables('TicketId')),equals(first(body('Find_Ticket_Message')?['value'])?['ThreadId']?['Id'],variables('Thread')?['Id']))", 'MESSAGE_ROUTE_CHANGED'),
            Use_Existing_Message=setvar('TicketMessage', "@first(body('Find_Ticket_Message')?['value'])"),
        )),
        Archive_Path=compose("@concat('ticket/',body('Read_Ticket')?['TicketCode'],'/thread/',variables('Thread')?['ThreadKey'],'/message/',variables('TicketMessage')?['MessageKey'])"),
        Check_Archive_Path=guard("@and(equals(uriComponent(body('Read_Ticket')?['TicketCode']),body('Read_Ticket')?['TicketCode']),not(contains(body('Read_Ticket')?['TicketCode'],'.')),equals(uriComponent(variables('Thread')?['ThreadKey']),variables('Thread')?['ThreadKey']),not(contains(variables('Thread')?['ThreadKey'],'.')),startsWith(variables('TicketMessage')?['MessageKey'],'INTMAIL-'),equals(uriComponent(variables('TicketMessage')?['MessageKey']),variables('TicketMessage')?['MessageKey']),not(contains(variables('TicketMessage')?['MessageKey'],'.')))", 'UNSAFE_ARCHIVE_PATH'),
        Ensure_Archive=condition("@not(equals(variables('TicketMessage')?['ArchiveStatus'],'Succeeded'))", {'Archive_Email': archive_scope, 'On_Archive_Failure': failure_scope}),
        Read_Ticket_Final=http('GET', "_api/web/lists/getByTitle('TSS_Tickets')/items(@{variables('TicketId')})?$select=Id,Status"),
        Read_Thread_Final=http('GET', "_api/web/lists/getByTitle('" + THREADS + "')/items(@{variables('Thread')?['Id']})"),
        Update_Thread_History=patch(THREADS, thread + "?['Id']", {
            'LastInboundAt': "@if(greater(ticks(coalesce(body('Read_Thread_Final')?['LastInboundAt'],'1900-01-01T00:00:00Z')),ticks(triggerBody()?['receivedDateTime'])),body('Read_Thread_Final')?['LastInboundAt'],triggerBody()?['receivedDateTime'])",
            'LastMessageAt': "@if(greater(ticks(coalesce(body('Read_Thread_Final')?['LastMessageAt'],'1900-01-01T00:00:00Z')),ticks(triggerBody()?['receivedDateTime'])),body('Read_Thread_Final')?['LastMessageAt'],triggerBody()?['receivedDateTime'])",
            'HasNewInbound': '@if(or(' + closed + ",greaterOrEquals(ticks(coalesce(body('Read_Thread_Final')?['LastInboundAt'],'1900-01-01T00:00:00Z')),ticks(triggerBody()?['receivedDateTime']))),coalesce(body('Read_Thread_Final')?['HasNewInbound'],false),true)",
        }, etag="@coalesce(outputs('Read_Thread_Final')?['headers']?['ETag'],body('Read_Thread_Final')?['@odata.etag'],body('Read_Thread_Final')?['odata.etag'])"),
    )
    failure_scope['runAfter'] = {'Archive_Email': ['Failed', 'TimedOut']}
    archive_scope['runAfter'] = {}
    return actions
