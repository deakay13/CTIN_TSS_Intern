"""WDL translation of the existing TSS data-scope admission semantics."""
from build_package import branch, item_uri, literal, normalized
from dispatch_common import choose, compose, each, secure, variable
from oauth_paging import bounded_read, invalid, query

ACTOR = 'minhnv@ctin.vn'
TICKET = "body('Read_auth_ticket')?['d']"
ASSIGNMENT = "items('Evaluate_auth_assignments')"
SCOPE = "body('Parse_auth_scope')"
RESOURCE = "outputs('Auth_resource')"


def fallback(primary, other):
    return f'if(empty({primary}), {other}, {primary})'


def scope_actions():
    scope_type = SCOPE + "?['scopeType']"
    keyed = f"contains(json('[\"Region\",\"Team\",\"Customer\",\"Project\"]'), {scope_type})"
    keys = "body('Auth_nonempty_scope_keys')"
    key_resource = f"if(equals({scope_type}, 'Region'), {RESOURCE}?['region'], if(equals({scope_type}, 'Team'), {RESOURCE}?['team'], if(equals({scope_type}, 'Customer'), {RESOURCE}?['customer'], {RESOURCE}?['project'])))"
    matches = f"or(equals({scope_type}, 'All'), and(equals({scope_type}, 'Assigned'), {RESOURCE}?['assigned']), and(equals({scope_type}, 'Participating'), {RESOURCE}?['participating']), and({keyed}, greater(length(body('Auth_matching_scope_keys')), 0)))"
    schema = {'type': 'object', 'required': ['scopeType'], 'properties': {
        'scopeType': {'type': 'string', 'enum': ['All', 'Own', 'Assigned', 'Participating', 'Region', 'Team', 'Customer', 'Project']},
        'keys': {'type': 'array', 'items': {'type': 'string'}}}}
    action = "items('Grant_auth_actions')?['PermissionActionId']"
    action_code = fallback(action + "?['ActionCode']", action + "?['Title']")
    return branch(
        ('Parse_auth_scope', secure({'type': 'ParseJson', 'inputs': {'content': "@outputs('Auth_scope_json')", 'schema': schema}})),
        ('Auth_nonempty_scope_keys', query(f"coalesce({SCOPE}?['keys'], json('[]'))", "not(empty(trim(item())))")),
        ('Check_auth_scope_shape', choose(f"if({keyed}, and(contains({SCOPE}, 'keys'), greater(length({keys}), 0)), not(contains({SCOPE}, 'keys')))",
            no={'Reject_auth_scope_shape': invalid()})),
        ('Auth_matching_scope_keys', query(keys, f"and(not(empty({key_resource})), equals(toLower(trim(item())), {key_resource}))")),
        ('Grant_auth_actions', each("body('Auth_assignment_actions')", {
            'Check_auth_resource_access': choose(f"or({matches}, and(equals({scope_type}, 'Own'), equals({action_code}, 'ticket.read'), {RESOURCE}?['own']))", {
                'Grant_auth_action': variable('AuthGranted', '@' + action_code, 'AppendToArrayVariable')})})),
    )


def assignment_actions():
    lookup = ASSIGNMENT + "?['PermissionSetId']"
    set_code = fallback(lookup + "?['PermissionSetCode']", lookup + "?['Title']")
    mapped_code = fallback("item()?['PermissionActionId']?['ActionCode']", "item()?['PermissionActionId']?['Title']")
    candidate_code = fallback("item()?['PermissionSetCode']", "item()?['Title']")
    text_uri = '@concat(' + literal("_api/web/lists/getbytitle('TSS_PermissionAssignments')/items(") + \
        ', string(' + ASSIGNMENT + "?['Id']), " + literal(')/FieldValuesAsText?$select=DataScopeJson') + ')'
    return branch(
        ('Auth_known_assignments', query("variables('AuthData')?['assignments']",
            "and(equals(item()?['IsActive'], true), contains(variables('AuthPrincipals'), " + normalized(fallback("item()?['PrincipalKey']", "item()?['Title']")) + '))')),
        ('Evaluate_auth_assignments', each("body('Auth_known_assignments')", branch(
            ('Read_auth_assignment_with_budget', bounded_read('Read_auth_assignment_text', text_uri)),
            ('Auth_scope_json', compose("@json(body('Read_auth_assignment_text')?['d']?['DataScopeJson'])")),
            ('Auth_assignment_set', query("variables('AuthData')?['sets']", f"equals({candidate_code}, {set_code})")),
            ('Auth_assignment_actions', query("variables('AuthData')?['mappings']",
                "and(equals(item()?['PermissionSetId']?['Id'], first(body('Auth_assignment_set'))?['Id']), contains(outputs('Auth_required_actions'), " + mapped_code + '))')),
            ('Evaluate_required_auth_scope', choose("and(equals(length(body('Auth_assignment_set')), 1), not(empty(body('Auth_assignment_actions'))))", scope_actions())),
        ))),
    )
