"""Single-principal OAuth pilot; never infer the actor from a command or message."""
import copy

from build_package import SITE, branch, get, item_uri, literal, normalized
from dispatch_claim import result_stop
from dispatch_common import choose, compose, each, guard, secure, variable
from oauth_paging import VARIABLES, catalog, catalog_actions, invalid, query
from oauth_scopes import ACTOR, TICKET, assignment_actions, fallback

PILOT_EMAIL = ACTOR
PILOT_OID = 'eed1271d-d002-45f2-aa30-3e2bca11394d'
OAUTH_VERSION = '1.0.0.6'


def resource_actions():
    source_ticket = "body('Get_ticket')?['d']?['Id']"
    text_uri = '@concat(' + literal("_api/web/lists/getbytitle('TSS_Tickets')/items(") + ', string(' + source_ticket + '), ' + literal(')/FieldValuesAsText?$select=CustomerSnapshotJson,ProjectSnapshotJson') + ')'
    snapshots = {}
    for kind in ['Customer', 'Project']:
        raw = f"trim(coalesce(body('Read_auth_ticket_text')?['d']?['{kind}SnapshotJson'], ''))"
        snapshots[kind.lower()] = f"@if(greater(coalesce({TICKET}?['{kind}Id']?['Id'], 0), 0), json(if(empty({raw}), 'null', {raw})), null)"
    return branch(
        ('Read_auth_ticket', get(item_uri('TSS_Tickets', source_ticket,
            'Id,CustomerCode,ProjectCode,CustomerId/Id,CustomerId/CustomerCode,ProjectId/Id,ProjectId/ProjectCode,'
            'AssignedTeamId/Id,AssignedTeamId/TeamCode,PrimaryAssignee/EMail,Author/EMail',
            'CustomerId,ProjectId,AssignedTeamId,PrimaryAssignee,Author'))),
        ('Read_auth_ticket_text', get(text_uri)),
        ('Read_auth_customer', get('@concat(' + literal("_api/web/lists/getbytitle('TSS_Customers')/items?$select=Id,Region&$top=1&$filter=Id eq ") +
            f", string(coalesce({TICKET}?['CustomerId']?['Id'], 0)))")),
        ('Check_auth_resource_records', guard('oauth_resource_records',
            f"and(greater(coalesce({TICKET}?['Id'], 0), 0), equals({TICKET}?['Id'], {source_ticket}), "
            f"if(greater(coalesce({TICKET}?['CustomerId']?['Id'], 0), 0), and(equals(length(body('Read_auth_customer')?['d']?['results']), 1), "
            f"equals(first(body('Read_auth_customer')?['d']?['results'])?['Id'], {TICKET}?['CustomerId']?['Id'])), true))",
            'TKT_COMM_PERMISSION_DENIED', 403)),
        ('Auth_snapshot_values', compose(snapshots)),
        ('Parse_auth_snapshots', secure({'type': 'ParseJson', 'inputs': {'content': {
            kind: "@coalesce(outputs('Auth_snapshot_values')?['" + kind + "'], json('{}'))" for kind in ['customer', 'project']},
            'schema': {'type': 'object', 'properties': {kind: {'type': 'object', 'properties': {'code': {'type': ['string', 'null']}}}
                for kind in ['customer', 'project']}}}})),
    )


def resource_projection():
    active = "or(equals(toLower(string(item()?['IsActive'])), 'true'), equals(string(item()?['IsActive']), '1'))"
    keys = {}
    for kind in ['Customer', 'Project']:
        identifier = f"coalesce({TICKET}?['{kind}Id']?['Id'], 0)"
        raw = f"outputs('Auth_snapshot_values')?['{kind.lower()}']"
        fallback_code = fallback(f"trim(coalesce({TICKET}?['{kind}Code'], ''))",
            fallback(f"trim(coalesce({TICKET}?['{kind}Id']?['{kind}Code'], ''))", f'string({identifier})'))
        value = f"if(greater({identifier}, 0), if(equals({raw}, null), {fallback_code}, if(empty({raw}?['code']), string({identifier}), {raw}?['code'])), '')"
        keys[kind.lower()] = '@' + normalized(value)
    assignee = fallback(f"trim(coalesce({TICKET}?['PrimaryAssignee']?['EMail'], ''))",
        "first(body('Auth_assignee_participants'))?['ParticipantId']?['EMail']")
    return branch(
        ('Auth_active_participants', query("variables('AuthData')?['participants']", active)),
        ('Auth_assignee_participants', query("body('Auth_active_participants')", "equals(item()?['Role'], 'Assignee')")),
        ('Auth_actor_participants', query("body('Auth_active_participants')", "equals(" + normalized("item()?['ParticipantId']?['EMail']") + ', ' + literal(ACTOR) + ')')),
        ('Auth_resource', compose({**keys,
            'region': '@' + normalized("first(body('Read_auth_customer')?['d']?['results'])?['Region']"),
            'team': '@' + normalized(TICKET + "?['AssignedTeamId']?['TeamCode']"),
            'own': '@equals(' + normalized(TICKET + "?['Author']?['EMail']") + ', ' + literal(ACTOR) + ')',
            'assigned': '@equals(' + normalized(assignee) + ', ' + literal(ACTOR) + ')',
            'participating': "@greater(length(body('Auth_actor_participants')), 0)",
        })),
    )


def build_authorization_actions():
    catalogs = [
        catalog('sets', 'TSS_PermissionSets', 'Id,Title,PermissionSetCode'),
        catalog('assignments', 'TSS_PermissionAssignments', 'Id,Title,PrincipalKey,PrincipalType,IsActive,PermissionSetId/Id,PermissionSetId/Title,PermissionSetId/PermissionSetCode', 'PermissionSetId'),
        catalog('mappings', 'TSS_PermissionSetActions', 'Id,PermissionSetId/Id,PermissionActionId/Id,PermissionActionId/ActionCode,PermissionActionId/Title', 'PermissionSetId,PermissionActionId'),
        catalog('members', 'TSS_TeamMembers', 'Id,EmployeeId/EMail,TeamId/Id,TeamId/TeamCode,TeamId/IsActive', 'EmployeeId,TeamId', literal("EmployeeId/EMail eq '" + ACTOR + "'")),
        catalog('participants', 'TSS_TicketParticipants', 'Id,Role,IsActive,TicketId/Id,ParticipantId/EMail', 'TicketId,ParticipantId',
            "concat('TicketIdId eq ', string(" + TICKET + "?['Id']))"),
    ]
    required = "if(equals(triggerBody()?['operation'], 'ReconcileOutbound'), json('[\"ticket.read\",\"ticket.communication.retry\",\"ticket.communication.view\"]'), if(equals(triggerBody()?['operation'], 'RetryOutbound'), json('[\"ticket.read\",\"ticket.communication.retry\"]'), if(equals(triggerBody()?['audience'], 'Customer'), json('[\"ticket.read\",\"ticket.communication.customer.send\"]'), json('[\"ticket.read\",\"ticket.communication.vendor.send\"]'))))"
    current = "items('Check_auth_sets')"
    current_code = fallback(current + "?['PermissionSetCode']", current + "?['Title']")
    other_code = fallback("item()?['PermissionSetCode']", "item()?['Title']")
    return branch(
        ('Auth_required_actions', compose('@' + required)),
        *resource_actions().items(),
        *catalog_actions(catalogs).items(),
        ('Parse_auth_catalog_data', secure({'type': 'ParseJson', 'inputs': {'content': "@variables('AuthData')",
            'schema': {'type': 'object', 'required': [c['key'] for c in catalogs], 'properties': {
                c['key']: {'type': 'array', 'items': {'type': 'object', 'required': ['Id'], 'properties': {'Id': {'type': 'integer', 'minimum': 1}}}}
                for c in catalogs}}}})),
        ('Check_auth_sets', each("variables('AuthData')?['sets']", branch(
            ('Auth_duplicate_sets', query("variables('AuthData')?['sets']", f"or(equals(item()?['Id'], {current}?['Id']), equals({other_code}, {current_code}))")),
            ('Validate_auth_set', choose(f"and(not(empty({current_code})), equals(length(body('Auth_duplicate_sets')), 1))", no={'Reject_auth_set': invalid()})),
        ))),
        ('Auth_user_principal', variable('AuthPrincipals', [ACTOR])),
        ('Auth_active_team_members', query("variables('AuthData')?['members']", 'and(equals(' + normalized("item()?['EmployeeId']?['EMail']") + ', ' + literal(ACTOR) + "), equals(item()?['TeamId']?['IsActive'], true), not(empty(" + normalized("item()?['TeamId']?['TeamCode']") + ')))')),
        ('Auth_team_principals', each("body('Auth_active_team_members')", {
            'Append_auth_team': variable('AuthPrincipals', '@' + normalized("items('Auth_team_principals')?['TeamId']?['TeamCode']"), 'AppendToArrayVariable')})),
        *resource_projection().items(),
        *assignment_actions().items(),
        ('Auth_missing_actions', query("outputs('Auth_required_actions')", "not(contains(variables('AuthGranted'), item()))")),
        ('Require_ticket_permission', guard('oauth_ticket_permission', "and(not(variables('AuthInvalid')), empty(body('Auth_missing_actions')))", 'TKT_COMM_PERMISSION_DENIED', 403)),
    )


def apply_oauth_authorization(document):
    document = copy.deepcopy(document)
    definition = document['properties']['definition']
    definition['contentVersion'] = OAUTH_VERSION
    trigger = definition['triggers']['manual']
    trigger['inputs'].update({'triggerAuthenticationType': 'User', 'triggerAllowedUsers': PILOT_OID, 'method': 'POST'})
    secure(trigger)
    original = definition['actions']
    identity = 'and(equals(' + normalized("triggerOutputs()?['headers']?['x-ms-user-id']") + ', ' + literal(PILOT_OID) + '), equals(' + normalized("triggerOutputs()?['headers']?['x-ms-user-email']") + ', ' + literal(PILOT_EMAIL) + '))'
    initial = branch(('Require_pilot_identity', guard('oauth_identity', identity, 'TKT_COMM_PERMISSION_DENIED', 403)),
        *[('Initialize_' + name, secure({'type': 'InitializeVariable', 'inputs': {'variables': [{'name': name, 'type': kind, 'value': value}]}}))
            for name, (kind, value) in VARIABLES.items()])
    original[next(iter(original))]['runAfter'] = {next(reversed(initial)): ['Succeeded']}
    original['Validate_new_dispatch']['runAfter'] = {'Authorize_oauth_ticket': ['Succeeded']}
    combined = dict(initial)
    for name, action in original.items():
        combined[name] = action
        if name == 'Validate_base_records':
            combined['Authorize_oauth_ticket'] = {'type': 'Scope', 'actions': build_authorization_actions(), 'runAfter': {name: ['Succeeded']}}
            combined['Handle_oauth_authorization_failure'] = {'type': 'Scope', 'runAfter': {'Authorize_oauth_ticket': ['Failed', 'TimedOut']},
                'actions': result_stop('oauth_authorization_failure', 403, 'Failed', 'Failed', 'TKT_COMM_PERMISSION_DENIED')}
    definition['actions'] = combined
    return document
