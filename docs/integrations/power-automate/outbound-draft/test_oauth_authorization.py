"""Generated OAuth admission tests; connectors are mocked, no tenant calls."""
import copy
import json
import unittest
import subprocess

from build_package import HERE, SITE, build_definition
from oauth_authorization import PILOT_EMAIL, PILOT_OID, apply_oauth_authorization
from test_dispatch_integration import TenantMock, walk
from test_wdl_runtime import run_graph


class OAuthTenant(TenantMock):
    def __init__(self, audience='Customer', scope=None):
        super().__init__(audience)
        self.ticket.update({'CustomerCode': 'CUST-2', 'ProjectCode': 'PROJECT-20',
            'CustomerId': {'Id': 2, 'CustomerCode': 'CUST-2'}, 'ProjectId': {'Id': 20, 'ProjectCode': 'PROJECT-20'},
            'Author': {'EMail': PILOT_EMAIL}, 'PrimaryAssignee': {'EMail': PILOT_EMAIL},
            'AssignedTeamId': {'Id': 7, 'TeamCode': 'TEAM-A'}})
        self.scope = json.dumps(scope or {'scopeType': 'All'})
        self.resource_text = {'CustomerSnapshotJson': '', 'ProjectSnapshotJson': ''}
        self.catalogs = {
            'AuthSets': [{'Id': 1, 'Title': 'COMM', 'PermissionSetCode': 'COMM'}],
            'AuthAssignments': [{'Id': 3, 'PrincipalKey': PILOT_EMAIL, 'PrincipalType': 'User', 'IsActive': True,
                'PermissionSetId': {'Id': 1, 'PermissionSetCode': 'COMM'}, 'DataScopeJson': self.scope}],
            'AuthMappings': [{'Id': i + 1, 'PermissionSetId': {'Id': 1}, 'PermissionActionId': {'Id': i + 1, 'ActionCode': code}}
                for i, code in enumerate(['ticket.read', 'ticket.communication.view', 'ticket.communication.customer.send',
                    'ticket.communication.vendor.send', 'ticket.communication.retry'])],
            'AuthMembers': [],
            'AuthParticipants': [{'Id': 4, 'IsActive': True, 'Role': 'Observer', 'ParticipantId': {'EMail': PILOT_EMAIL}}],
        }

    def default(self, name, request):
        if name == 'Read_auth_catalog_page':
            uri = request['parameters']['parameters/uri']
            list_to_key = {'TSS_PermissionSets': 'AuthSets', 'TSS_PermissionAssignments': 'AuthAssignments',
                'TSS_PermissionSetActions': 'AuthMappings', 'TSS_TeamMembers': 'AuthMembers', 'TSS_TicketParticipants': 'AuthParticipants'}
            key = next(key for name, key in list_to_key.items() if "getbytitle('" + name + "')" in uri)
            return self.row({'results': self.catalogs[key]})
        if name == 'Read_auth_ticket': return self.row(self.ticket)
        if name == 'Read_auth_ticket_text': return self.row(self.resource_text)
        if name == 'Read_auth_customer': return self.row({'results': [{'Id': 2, 'Region': 'Miền Bắc'}]})
        if name == 'Read_auth_assignment_text':
            import re
            assignment_id = int(re.search(r'/items\((\d+)\)', request['parameters']['parameters/uri']).group(1))
            row = next(row for row in self.catalogs['AuthAssignments'] if row['Id'] == assignment_id)
            return self.row({'DataScopeJson': row['DataScopeJson']})
        return super().default(name, request)


def execute(tenant, headers=None):
    template = json.loads((HERE / 'definition.json').read_text(encoding='utf-8'))
    document = apply_oauth_authorization(build_definition(template))
    graph = document['properties']['definition']['actions']
    mocks = {name: tenant.record for name, action, _ in walk(graph) if action['type'] in ['OpenApiConnection', 'Http']}
    return run_graph(graph, tenant.command, mocks, mock_state={'trigger_headers': headers if headers is not None else {
        'x-ms-user-id': PILOT_OID, 'x-ms-user-email': PILOT_EMAIL}})


def assert_denied(test, tenant, headers=None):
    response, results = execute(tenant, headers)
    test.assertEqual(response and response['statusCode'], 403, results)
    test.assertEqual(response['body']['safeErrorCode'], 'TKT_COMM_PERMISSION_DENIED')
    test.assertFalse(any(name in ['Get_outbox', 'Create_graph_draft', 'Claim_outbox', 'Send_graph_draft', 'Mark_message_sent']
        for name, _ in tenant.calls), tenant.calls)
    for name, request in tenant.calls:
        test.assertEqual(request['parameters'].get('parameters/method'), 'GET', name)
        test.assertEqual(request['host']['connectionName'], 'shared_sharepointonline', name)
    return results


class OAuthAuthorizationTests(unittest.TestCase):
    def test_permitted_customer_and_vendor_keep_existing_delivery(self):
        for audience in ['Customer', 'Vendor']:
            with self.subTest(audience=audience):
                tenant = OAuthTenant(audience)
                response, results = execute(tenant)
                self.assertEqual(response['statusCode'], 200, results)
                self.assertEqual(response['body']['deliveryStatus'], 'Sent')
                self.assertEqual(sum(name == 'Send_graph_draft' for name, _ in tenant.calls), 1)

    def test_identity_missing_or_spoofed_denies_before_sharepoint(self):
        for headers in [{}, {'x-ms-user-id': PILOT_OID}, {'x-ms-user-id': 'other', 'x-ms-user-email': PILOT_EMAIL},
            {'x-ms-user-id': PILOT_OID, 'x-ms-user-email': 'flow.erp@ctin.vn'}]:
            with self.subTest(headers=headers):
                tenant = OAuthTenant()
                assert_denied(self, tenant, headers)
                self.assertEqual(tenant.calls, [])

    def test_missing_read_send_or_inactive_assignment_denies(self):
        for removed in ['ticket.read', 'ticket.communication.customer.send', 'inactive']:
            with self.subTest(removed=removed):
                tenant = OAuthTenant()
                if removed == 'inactive': tenant.catalogs['AuthAssignments'][0]['IsActive'] = False
                else: tenant.catalogs['AuthMappings'] = [m for m in tenant.catalogs['AuthMappings'] if m['PermissionActionId']['ActionCode'] != removed]
                assert_denied(self, tenant)

    def test_scope_matches_and_misses(self):
        for scope, key in [('Region', 'miền bắc'), ('Team', 'team-a'), ('Customer', 'cust-2'), ('Project', 'project-20')]:
            with self.subTest(scope=scope):
                tenant = OAuthTenant(scope={'scopeType': scope, 'keys': [' ' + key.upper() + ' ']})
                response, results = execute(tenant)
                self.assertEqual(response['statusCode'], 200, results)
                assert_denied(self, OAuthTenant(scope={'scopeType': scope, 'keys': ['wrong']}))
        for scope in ['Assigned', 'Participating']:
            response, results = execute(OAuthTenant(scope={'scopeType': scope}))
            self.assertEqual(response['statusCode'], 200, results)
        assert_denied(self, OAuthTenant(scope={'scopeType': 'Own'}))

    def test_malformed_relevant_scope_denies_even_with_other_all_grant(self):
        for raw in ['{', 'null', '[]', '{"scopeType":"Unknown"}', '{"scopeType":"Region","keys":[]}',
            '{"scopeType":"Region","keys":[1]}', '{"scopeType":"All","keys":[]}', '{"scopeType":"Team","keys":[" "]}']:
            with self.subTest(raw=raw):
                tenant = OAuthTenant()
                row = copy.deepcopy(tenant.catalogs['AuthAssignments'][0])
                row.update({'Id': 5, 'DataScopeJson': raw})
                tenant.catalogs['AuthAssignments'].append(row)
                assert_denied(self, tenant)

    def test_reconcile_needs_view_retry_read_and_never_sends(self):
        tenant = OAuthTenant()
        tenant.command['operation'] = 'ReconcileOutbound'
        response, results = execute(tenant)
        self.assertEqual(response['statusCode'], 202, results)
        self.assertFalse(any(name == 'Send_graph_draft' for name, _ in tenant.calls))
        for missing in ['ticket.read', 'ticket.communication.view', 'ticket.communication.retry']:
            tenant = OAuthTenant()
            tenant.command['operation'] = 'ReconcileOutbound'
            tenant.catalogs['AuthMappings'] = [m for m in tenant.catalogs['AuthMappings'] if m['PermissionActionId']['ActionCode'] != missing]
            assert_denied(self, tenant)

    def test_assigned_and_participating_require_current_active_people(self):
        tenant = OAuthTenant(scope={'scopeType': 'Assigned'})
        tenant.ticket['PrimaryAssignee'] = {'EMail': 'other@ctin.vn'}
        assert_denied(self, tenant)
        tenant = OAuthTenant(scope={'scopeType': 'Participating'})
        tenant.catalogs['AuthParticipants'][0]['IsActive'] = False
        assert_denied(self, tenant)
        tenant = OAuthTenant(scope={'scopeType': 'Assigned'})
        tenant.ticket['PrimaryAssignee'] = None
        tenant.catalogs['AuthParticipants'][0]['Role'] = 'Assignee'
        self.assertEqual(execute(tenant)[0]['statusCode'], 200)

    def test_support_team_principal_requires_current_active_membership(self):
        for active in [True, False]:
            tenant = OAuthTenant()
            tenant.catalogs['AuthAssignments'][0].update({'PrincipalKey': ' TEAM-A ', 'PrincipalType': 'SupportTeam'})
            tenant.catalogs['AuthMembers'] = [{'Id': 6, 'EmployeeId': {'EMail': PILOT_EMAIL.upper()},
                'TeamId': {'Id': 7, 'TeamCode': 'team-a', 'IsActive': active}}]
            if active: self.assertEqual(execute(tenant)[0]['statusCode'], 200)
            else: assert_denied(self, tenant)

    def test_snapshot_precedence_and_lookup_id_fallback(self):
        for kind in ['Customer', 'Project']:
            tenant = OAuthTenant(scope={'scopeType': kind, 'keys': ['snap-code']})
            tenant.resource_text[kind + 'SnapshotJson'] = '{"code":"snap-code"}'
            self.assertEqual(execute(tenant)[0]['statusCode'], 200)
            tenant = OAuthTenant(scope={'scopeType': kind, 'keys': ['cust-2' if kind == 'Customer' else 'project-20']})
            tenant.resource_text[kind + 'SnapshotJson'] = '{"code":"snap-code"}'
            assert_denied(self, tenant)
            tenant = OAuthTenant(scope={'scopeType': kind, 'keys': ['2' if kind == 'Customer' else '20']})
            tenant.resource_text[kind + 'SnapshotJson'] = '{}'
            self.assertEqual(execute(tenant)[0]['statusCode'], 200)

    def test_unknown_principal_is_not_used_even_if_actor_email_on_message_matches(self):
        tenant = OAuthTenant()
        tenant.catalogs['AuthAssignments'][0]['PrincipalKey'] = 'flow.erp@ctin.vn'
        tenant.message['ActorEmail'] = 'flow.erp@ctin.vn'
        assert_denied(self, tenant)

    def test_duplicate_permission_sets_and_missing_customer_fail_closed(self):
        for change in ['id', 'code', 'customer']:
            tenant = OAuthTenant()
            if change == 'customer': tenant.overrides['Read_auth_customer'] = tenant.row({'results': []})
            else: tenant.catalogs['AuthSets'].append({'Id': 1 if change == 'id' else 2,
                'PermissionSetCode': 'OTHER' if change == 'id' else 'COMM'})
            assert_denied(self, tenant)

    def test_catalog_paging_follows_next_and_does_not_drop_permissions_on_later_page(self):
        tenant = OAuthTenant()
        expected_prefix = SITE + "/_api/web/lists/getbytitle('TSS_PermissionSetActions')/items?"
        def page(name, request, state):
            uri = request['parameters']['parameters/uri']
            if "getbytitle('TSS_PermissionSetActions')" not in uri: return tenant.default(name, request)
            if 'page=2' in uri: return tenant.row({'results': tenant.catalogs['AuthMappings']})
            return tenant.row({'results': [], '__next': expected_prefix + 'page=2'})
        tenant.overrides['Read_auth_catalog_page'] = page
        self.assertEqual(execute(tenant)[0]['statusCode'], 200)
        self.assertEqual(sum(name == 'Read_auth_catalog_page' for name, _ in tenant.calls), 6)

    def test_bad_continuation_and_page_limit_deny_without_write(self):
        for mode in ['outside', 'loop', 'malformed', 'http']:
            tenant = OAuthTenant()
            def page(name, request, state):
                uri = request['parameters']['parameters/uri']
                if "getbytitle('TSS_PermissionSets')" not in uri: return tenant.default(name, request)
                if mode == 'http': return {'statusCode': 500}
                if mode == 'malformed': return tenant.row({'results': {}})
                link = 'https://example.invalid/collect' if mode == 'outside' else SITE + "/_api/web/lists/getbytitle('TSS_PermissionSets')/items?page=2"
                return tenant.row({'results': tenant.catalogs['AuthSets'], '__next': link})
            tenant.overrides['Read_auth_catalog_page'] = page
            assert_denied(self, tenant)
            self.assertFalse(any('example.invalid' in request['parameters']['parameters/uri'] for _, request in tenant.calls))
            self.assertLessEqual(sum(name == 'Read_auth_catalog_page' for name, _ in tenant.calls), 24)

    def test_global_read_budget_is_bounded(self):
        tenant = OAuthTenant()
        assignment = tenant.catalogs['AuthAssignments'][0]
        tenant.catalogs['AuthAssignments'] = [{**copy.deepcopy(assignment), 'Id': n + 1} for n in range(78)]
        assert_denied(self, tenant)
        self.assertLessEqual(sum(name.startswith('Read_auth_') for name, _ in tenant.calls), 80)

    def test_canonical_gateway_policy_agrees_on_required_actions_and_scopes(self):
        tenants = []
        for operation in ['SendOutbound', 'RetryOutbound', 'ReconcileOutbound']:
            for scope in [{'scopeType': 'All'}, {'scopeType': 'Own'}, {'scopeType': 'Assigned'}, {'scopeType': 'Participating'},
                {'scopeType': 'Region', 'keys': ['Miền Bắc']}, {'scopeType': 'Region', 'keys': ['Miền Nam']},
                {'scopeType': 'Team', 'keys': ['TEAM-A']}, {'scopeType': 'Customer', 'keys': ['CUST-2']},
                {'scopeType': 'Project', 'keys': ['PROJECT-20']}]:
                tenant = OAuthTenant(scope=scope)
                tenant.command['operation'] = operation
                tenants.append(tenant)
        fixtures = []
        for tenant in tenants:
            fixtures.append({'email': PILOT_EMAIL, 'ticketId': tenant.ticket['Id'], 'command': tenant.command, 'data': {
                'TSS_PermissionSets': tenant.catalogs['AuthSets'], 'TSS_PermissionAssignments': tenant.catalogs['AuthAssignments'],
                'TSS_PermissionSetActions': tenant.catalogs['AuthMappings'], 'TSS_TeamMembers': tenant.catalogs['AuthMembers'],
                'TSS_TicketParticipants': tenant.catalogs['AuthParticipants'], 'TSS_Tickets': [tenant.ticket],
                'TSS_Customers': [{'Id': 2, 'Region': 'Miền Bắc'}],
            }})
        process = subprocess.run(['node', str(HERE / 'test_oauth_policy_oracle.mjs')], input=json.dumps(fixtures),
            text=True, capture_output=True, check=True, encoding='utf-8')
        expected = json.loads(process.stdout)
        actual = [execute(tenant)[0]['statusCode'] != 403 for tenant in tenants]
        self.assertEqual(actual, expected)


if __name__ == '__main__': unittest.main()
