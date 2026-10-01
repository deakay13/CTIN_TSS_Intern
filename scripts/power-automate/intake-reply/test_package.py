"""Offline checks of generated WDL. Does not replace Power Automate validation."""
import copy
import json
import re
import unittest
from datetime import datetime
from urllib.parse import quote, unquote
from build_package import build_actions, walk, validate, retarget_actions, source_environment


class Expression:
    """Parse WDL expressions; evaluate the routing subset against fixture data."""
    def __init__(self, source):
        self.tokens = re.findall(r"'(?:''|[^'])*'|[A-Za-z_][A-Za-z_0-9]*|-?\d+|[(),?\[\]]", source)
        compact = re.sub(r'\s+', '', source)
        # Whitespace inside string literals must remain intact.
        joined = ''.join(self.tokens)
        if re.sub(r'\s+', '', joined) != compact:
            raise ValueError('Unparsed expression: ' + source)
        self.pos = 0
        self.ast = self.read()
        if self.pos != len(self.tokens):
            raise ValueError('Trailing expression: ' + source)

    def consume(self, token=None):
        result = self.tokens[self.pos]
        self.pos += 1
        if token is not None and result != token:
            raise ValueError((token, result))
        return result

    def read(self):
        token = self.consume()
        if token.startswith("'"):
            node = ('literal', token[1:-1].replace("''", "'"))
        elif token in ('true', 'false', 'null'):
            node = ('literal', {'true': True, 'false': False, 'null': None}[token])
        elif re.fullmatch(r'-?\d+', token):
            node = ('literal', int(token))
        else:
            self.consume('(')
            args = []
            if self.tokens[self.pos] != ')':
                args.append(self.read())
                while self.tokens[self.pos] == ',':
                    self.consume(',')
                    args.append(self.read())
            self.consume(')')
            node = ('call', token, args)
        while self.pos < len(self.tokens) and self.tokens[self.pos] in ('?', '['):
            optional = self.tokens[self.pos] == '?'
            if optional:
                self.consume('?')
            self.consume('[')
            prop = self.read()
            self.consume(']')
            node = ('property', node, prop, optional)
        return node


def empty(value):
    """Power Automate empty() rejects numbers/booleans; null is empty."""
    if value is not None and not isinstance(value, (str, list, dict)):
        raise TypeError('empty() expects string, array or object, got ' + type(value).__name__)
    return value is None or value == '' or value == [] or value == {}


class RouteRunner:
    def __init__(self, messages=(), parents=None, mapped=(), dedup=(), incomplete=False, subject='Subject'):
        self.vars, self.results, self.current = {}, {}, {}
        self.messages, self.parents, self.mapped, self.dedup = list(messages), parents or {}, list(mapped), list(dedup)
        self.incomplete, self.route, self.stopped = incomplete, None, None
        self.trigger = {'internetMessageId': '<new@example.com>', 'conversationId': 'ABC',
                        'id': 'provider-id', 'from': 'test@example.com', 'subject': subject, 'attachments': []}
        self.item = None

    def expr(self, source):
        return self.eval(Expression(source.lstrip('@')).ast)

    def eval(self, ast):
        kind = ast[0]
        if kind == 'literal':
            return ast[1]
        if kind == 'property':
            parent, prop = self.eval(ast[1]), self.eval(ast[2])
            if parent is None and ast[3]:
                return None
            return parent.get(prop) if isinstance(parent, dict) else parent[prop]
        name, children = ast[1:]
        if name == 'if':
            return self.eval(children[1] if self.eval(children[0]) else children[2])
        args = [self.eval(child) for child in children]
        functions = {
            'triggerBody': lambda: self.trigger, 'variables': lambda n: self.vars[n],
            'body': lambda n: self.results[n], 'outputs': lambda n: self.results[n],
            'items': lambda n: self.current[n], 'item': lambda: self.item,
            'coalesce': lambda *a: next((v for v in a if v is not None), None),
            'trim': lambda x: x.strip(), 'toLower': lambda x: x.lower(), 'length': len,
            'empty': empty,
            'equals': lambda x, y: x == y, 'not': lambda x: not x,
            'and': lambda *a: all(a), 'or': lambda *a: any(a),
            'lessOrEquals': lambda x, y: x <= y, 'greater': lambda x, y: x > y,
            'less': lambda x, y: x < y, 'contains': lambda x, y: y in x,
            'createArray': lambda *a: list(a), 'int': int,
            'string': lambda value: json.dumps(value) if isinstance(value, (dict, list)) else str(value),
            'first': lambda x: x[0], 'last': lambda x: x[-1], 'take': lambda x, n: x[:n],
            'split': lambda x, delimiter: x.split(delimiter), 'startsWith': lambda x, y: x.startswith(y),
            'json': json.loads, 'concat': lambda *a: ''.join(map(str, a)), 'replace': lambda x, a, b: x.replace(a, b),
            'uriComponent': lambda x: quote(x, safe=''), 'decodeUriComponent': unquote,
            'union': lambda x, y: list(dict.fromkeys(x + y)),
            'setProperty': lambda obj, prop, value: dict(obj, **{prop: value}),
            'ticks': lambda value: datetime.fromisoformat(value.replace('Z', '+00:00')).timestamp(),
            'greaterOrEquals': lambda x, y: x >= y,
        }
        return functions[name](*args)

    def run(self, actions):
        for name, action in actions.items():
            if self.stopped or self.route:
                return
            kind = action['type']
            inputs = action.get('inputs')
            if name in ('Ticket_History', 'Save_Intake_History'):
                self.route = name
                return
            if kind == 'Compose':
                self.results[name] = self.expr(inputs)
            elif kind == 'InitializeVariable':
                for var in inputs['variables']:
                    self.vars[var['name']] = copy.deepcopy(var['value'])
            elif kind in ('SetVariable', 'AppendToArrayVariable'):
                val = inputs['value']
                val = self.expr(val) if isinstance(val, str) and val.startswith('@') else val
                if kind == 'SetVariable':
                    self.vars[inputs['name']] = val
                else:
                    self.vars[inputs['name']].append(val)
            elif kind == 'If':
                self.run(action['actions'] if self.expr(action['expression']) else action['else']['actions'])
            elif kind == 'Foreach':
                for row in self.expr(action['foreach']):
                    self.current[name] = row
                    self.run(action['actions'])
            elif kind == 'Query':
                result = []
                for row in self.expr(inputs['from']):
                    self.item = row
                    if self.expr(inputs['where']):
                        result.append(row)
                self.results[name] = result
            elif kind == 'Terminate':
                self.stopped = inputs['runError']['code']
            elif kind == 'OpenApiConnection':
                if name == 'Read_Parent':
                    self.results[name] = self.parents[self.current['Read_Parents']]
                else:
                    rows = {'Find_Intake_Dedup': self.dedup, 'Read_Conversation_Messages': self.messages,
                            'Read_Mapped_Threads': self.mapped}[name]
                    self.results[name] = {'value': rows}
                    if name == 'Read_Conversation_Messages' and self.incomplete:
                        self.results[name]['odata.nextLink'] = 'next-page'
            else:
                raise AssertionError(kind)


class PackageTests(unittest.TestCase):
    def test_staging_retargets_all_writes_and_archive_paths(self):
        connections = {'/providers/Microsoft.PowerApps/apis/shared_office365': 'staging_outlook',
                       '/providers/Microsoft.PowerApps/apis/shared_sharepointonline': 'staging_sharepoint'}
        result = retarget_actions(build_actions(), 'https://ctinhn.sharepoint.com/sites/TestSite', 'flow.erp@ctin.vn', connections)
        raw = json.dumps(result)
        self.assertNotIn('ho-tro-ky-thuat', raw)
        self.assertNotIn('ctac@ctin.vn', raw)
        self.assertIn('/sites/TestSite/', raw)
        for _, action in walk(result):
            if action['type'] == 'OpenApiConnection':
                host = action['inputs']['host']
                self.assertEqual(host['connectionName'], connections[host['apiId']])
                dataset = action['inputs']['parameters'].get('dataset')
                if dataset:
                    self.assertEqual(dataset, 'https://ctinhn.sharepoint.com/sites/TestSite')
        validate({'actions': result})

    def test_production_targeting_does_not_change_actions(self):
        actions = build_actions()
        connections = {'/providers/Microsoft.PowerApps/apis/shared_office365': 'shared_office365-1',
                       '/providers/Microsoft.PowerApps/apis/shared_sharepointonline': 'shared_sharepointonline'}
        self.assertEqual(actions, retarget_actions(actions, 'https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat', 'ctac@ctin.vn', connections))

    def test_every_expression_parses(self):
        def check(value):
            if isinstance(value, dict):
                for child in value.values(): check(child)
            elif isinstance(value, list):
                for child in value: check(child)
            elif isinstance(value, str):
                if value.startswith('@') and not value.startswith('@{'):
                    Expression(value[1:])
                else:
                    for expression in re.findall(r'@\{([^{}]+)\}', value): Expression(expression)
        check(build_actions())

    def test_references_and_no_ticket_mutations(self):
        self.assertGreater(validate({'actions': build_actions()}), 100)

    def test_observed_multiple_intakes_one_ticket(self):
        parents = {id: {'Status': 'New'} for id in (211, 213, 214, 215)}
        parents[211] = {'Status': 'Confirmed', 'ConfirmedTicketId': {'Id': 3066}}
        runner = RouteRunner([{'IntakeId': {'Id': id}} for id in parents], parents)
        runner.run(build_actions())
        self.assertEqual(runner.route, 'Ticket_History')
        self.assertEqual(runner.vars['TicketId'], 3066)
        self.assertEqual(runner.vars['IntakeId'], 0)

    def test_two_tickets_never_guess(self):
        runner = RouteRunner([{'IntakeId': {'Id': 1}}, {'IntakeId': {'Id': 2}}], {
            1: {'Status': 'Confirmed', 'ConfirmedTicketId': {'Id': 11}},
            2: {'Status': 'Confirmed', 'ConfirmedTicketId': {'Id': 12}}})
        runner.run(build_actions())
        self.assertEqual(runner.stopped, 'AMBIGUOUS_ROUTE')
        self.assertIsNone(runner.route)

    def test_multiple_primary_same_parent_is_safe(self):
        runner = RouteRunner([{'IntakeId': {'Id': 1}}, {'IntakeId': {'Id': 1}}], {1: {'Status': 'New'}})
        runner.run(build_actions())
        self.assertEqual(runner.route, 'Save_Intake_History')
        self.assertEqual(runner.vars['IntakeId'], 1)

    def test_confirmed_without_lookup_is_review(self):
        runner = RouteRunner([{'IntakeId': {'Id': 1}}], {1: {'Status': 'Confirmed'}})
        runner.run(build_actions())
        self.assertEqual(runner.stopped, 'AMBIGUOUS_ROUTE')

    def test_incomplete_query_is_review(self):
        runner = RouteRunner(incomplete=True)
        runner.run(build_actions())
        self.assertEqual(runner.stopped, 'CONVERSATION_INCOMPLETE')

    def test_unknown_reply_not_new_intake(self):
        runner = RouteRunner(subject='RE: Unknown issue')
        runner.run(build_actions())
        self.assertEqual(runner.stopped, 'UNMATCHED_REPLY')

    def test_new_email(self):
        runner = RouteRunner()
        runner.run(build_actions())
        self.assertEqual(runner.route, 'Save_Intake_History')
        self.assertEqual(runner.vars['IntakeId'], 0)

    def test_empty_identity(self):
        runner = RouteRunner()
        runner.trigger.update(internetMessageId='', id='')
        runner.run(build_actions())
        self.assertEqual(runner.stopped, 'INVALID_IDENTITY')

    def test_ticket_closed_history_only(self):
        actions = dict(walk(build_actions()))
        # Closed is only used to preserve unread state; no Ticket workflow writes.
        payload = actions['Update_Thread_History']['inputs']['parameters']['parameters/body']
        self.assertIn("equals(toLower(body('Read_Ticket_Final')?['Status']),'closed')", payload)
        self.assertNotIn(",'Status',", payload)
        self.assertIn("coalesce(body('Read_Thread_Final')?['HasNewInbound'],false)", payload)

    def test_closed_ticket_does_not_set_unread_or_regress_dates(self):
        actions = dict(walk(build_actions()))
        payload = actions['Update_Thread_History']['inputs']['parameters']['parameters/body']
        runner = RouteRunner()
        runner.trigger['receivedDateTime'] = '2026-09-24T01:00:00Z'
        runner.results['Read_Ticket_Final'] = {'Status': 'Closed'}
        runner.results['Read_Thread_Final'] = {'LastMessageAt': '2026-09-24T02:00:00Z', 'LastInboundAt': None, 'HasNewInbound': False}
        result = json.loads(runner.expr(payload))
        self.assertFalse(result['HasNewInbound'])
        self.assertEqual(result['LastMessageAt'], '2026-09-24T02:00:00Z')
        self.assertEqual(result['LastInboundAt'], '2026-09-24T01:00:00Z')

    def test_active_ticket_new_reply_sets_unread_but_replay_does_not(self):
        actions = dict(walk(build_actions()))
        payload = actions['Update_Thread_History']['inputs']['parameters']['parameters/body']
        runner = RouteRunner()
        runner.trigger['receivedDateTime'] = '2026-09-24T01:00:00Z'
        runner.results['Read_Ticket_Final'] = {'Status': 'InProgress'}
        runner.results['Read_Thread_Final'] = {'LastInboundAt': None, 'LastMessageAt': None, 'HasNewInbound': False}
        self.assertTrue(json.loads(runner.expr(payload))['HasNewInbound'])
        runner.results['Read_Thread_Final']['LastInboundAt'] = runner.trigger['receivedDateTime']
        self.assertFalse(json.loads(runner.expr(payload))['HasNewInbound'])

    def test_pending_archive_retries_and_success_skips_files(self):
        action = dict(walk(build_actions()))['Ensure_Archive']
        runner = RouteRunner()
        for status, expected in [('Pending', True), ('Failed', True), ('Succeeded', False)]:
            runner.vars['TicketMessage'] = {'ArchiveStatus': status}
            self.assertEqual(runner.expr(action['expression']), expected)
        self.assertEqual(action['actions']['On_Archive_Failure']['runAfter'], {'Archive_Email': ['Failed', 'TimedOut']})

    def test_existing_message_cannot_move_to_different_ticket(self):
        expr = dict(walk(build_actions()))['Verify_Existing_Message_Route']['expression']
        runner = RouteRunner()
        runner.vars.update(TicketId=3066, Thread={'Id': 9})
        runner.results['Find_Ticket_Message'] = {'value': [{'TicketId': {'Id': 3057}, 'ThreadId': {'Id': 9}}]}
        self.assertFalse(runner.expr(expr))
        runner.results['Find_Ticket_Message']['value'][0]['TicketId']['Id'] = 3066
        self.assertTrue(runner.expr(expr))


if __name__ == '__main__':
    unittest.main(verbosity=2)
