"""Preserve per-email Intake history, including retrying missing attachments."""
from flow_actions import SITE, chain, compose, setvar, condition, guard, connector, http, items, odata_eq, complete, loop, post, patch


def intake_attachments():
    return chain(
        Read_Intake_Attachments=http('GET', "_api/web/lists/getByTitle('TSS_IntakeRequests')/items(@{variables('IntakeId')})/AttachmentFiles?$select=FileName&$top=500"),
        Check_Attachment_List_Complete=guard('@' + complete('Read_Intake_Attachments'), 'ATTACHMENT_LIST_INCOMPLETE'),
        Save_Intake_Attachments=loop("@range(0,length(coalesce(triggerBody()?['attachments'],json('[]'))))", chain(
            Intake_Attachment_Name=compose("@concat('IM-',string(variables('IntakeMessage')?['Id']),'-',string(items('Save_Intake_Attachments')),'.',toLower(last(split(triggerBody()?['attachments'][items('Save_Intake_Attachments')]?['name'],'.'))))"),
            Find_Saved_Intake_Attachment={'type': 'Query', 'inputs': {
                'from': "@body('Read_Intake_Attachments')?['value']",
                'where': "@equals(item()?['FileName'],outputs('Intake_Attachment_Name'))"}},
            If_Attachment_Not_Saved=condition("@equals(length(body('Find_Saved_Intake_Attachment')),0)", {
                'Add_Intake_Attachment': connector('CreateAttachment', {
                    'dataset': SITE, 'table': 'TSS_IntakeRequests', 'itemId': "@variables('IntakeId')",
                    'displayName': "@outputs('Intake_Attachment_Name')",
                    'body': "@base64ToBinary(triggerBody()?['attachments'][items('Save_Intake_Attachments')]?['contentBytes'])"})}),
        )),
    )


def new_or_reply_intake():
    return chain(
        If_New_Intake=condition("@equals(variables('IntakeId'),0)", chain(
            Find_Source_Intake=items('TSS_IntakeRequests', 'Id,Status', odata_eq('SourceMessageId', "outputs('Email_Key')"), top=2),
            Check_Source_Unique=guard("@and(" + complete('Find_Source_Intake') + ",lessOrEquals(length(body('Find_Source_Intake')?['value']),1))", 'SOURCE_AMBIGUOUS'),
            Ensure_Intake=condition("@equals(length(body('Find_Source_Intake')?['value']),0)", chain(
                Create_New_Intake=post('TSS_IntakeRequests', {
                    'IntakeCode': "@concat('INT-',guid())", 'Title': "@outputs('Email_Subject')",
                    'Subject': "@outputs('Email_Subject')", 'SourceType': 'Email', 'Status': 'New',
                    'SourceMessageId': "@outputs('Email_Key')", 'BodyOriginal': "@coalesce(triggerBody()?['body'],'(empty)')",
                    'ReceivedAt': "@triggerBody()?['receivedDateTime']", 'SenderEmail': "@triggerBody()?['from']",
                    'SenderName': "@triggerBody()?['from']", 'CcRecipientsJson': "@string(split(coalesce(triggerBody()?['ccRecipients'],''),';'))",
                }),
                Use_New_Intake=setvar('IntakeId', "@body('Create_New_Intake')?['Id']"),
            ), {'Use_Source_Intake': setvar('IntakeId', "@first(body('Find_Source_Intake')?['value'])?['Id']")}),
            Set_Primary=setvar('IsPrimary', True),
        )),
        Read_Intake_Before_Write=http('GET', "_api/web/lists/getByTitle('TSS_IntakeRequests')/items(@{variables('IntakeId')})?$select=Id,Status,Created,ConfirmedTicketId/Id,MatchedTicketId/Id&$expand=ConfirmedTicketId,MatchedTicketId"),
        Check_Intake_Not_Converted=guard("@and(equals(int(coalesce(body('Read_Intake_Before_Write')?['ConfirmedTicketId']?['Id'],0)),0),equals(int(coalesce(body('Read_Intake_Before_Write')?['MatchedTicketId']?['Id'],0)),0),not(contains(createArray('Confirmed','Routed'),body('Read_Intake_Before_Write')?['Status'])))", 'INTAKE_CONVERTED_DURING_RUN'),
        If_Primary_Code=condition("@variables('IsPrimary')", {
            'Update_Intake_Code': patch('TSS_IntakeRequests', "variables('IntakeId')", {
                'IntakeCode': "@concat('INT-',formatDateTime(body('Read_Intake_Before_Write')?['Created'],'yyyy'),'-',string(variables('IntakeId')))"})}),
        Read_Last_Sequence=items('TSS_IntakeMessages', 'Id,SequenceNo', "concat('IntakeIdId eq ',string(variables('IntakeId')))", top=1, order='SequenceNo desc'),
        Create_Intake_Message=post('TSS_IntakeMessages', {
            'Title': "@outputs('Email_Key')", 'IntakeIdId': "@variables('IntakeId')",
            'IdempotencyKey': "@outputs('Email_Key')", 'InternetMessageId': "@triggerBody()?['internetMessageId']",
            'ConversationId': "@outputs('Conversation_Id')", 'IsPrimary': "@variables('IsPrimary')",
            'SequenceNo': "@if(equals(length(body('Read_Last_Sequence')?['value']),0),1,add(int(first(body('Read_Last_Sequence')?['value'])?['SequenceNo']),1))",
            'Subject': "@outputs('Email_Subject')", 'SenderEmail': "@triggerBody()?['from']", 'SenderName': "@triggerBody()?['from']",
            'BodyOriginal': "@coalesce(triggerBody()?['body'],'(empty)')", 'ReceivedAt': "@triggerBody()?['receivedDateTime']",
            'MailboxAddress': 'ctac@ctin.vn', 'CorrelationId': "@triggerBody()?['id']",
            'CcRecipientsJson': "@string(split(coalesce(triggerBody()?['ccRecipients'],''),';'))",
        }),
        Use_Intake_Message=setvar('IntakeMessage', "@body('Create_Intake_Message')"),
    )
