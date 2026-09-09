"""Minimal interpreter for the WDL expression subset emitted by this flow.

Executes generated If/Scope/OpenApiConnection/Response/Terminate action
graphs against mocked connector results, so tests exercise the generated
conditions and write payloads instead of shortcut path checks.
"""

import json
import base64
import datetime
import unittest
import urllib.parse


class TerminateFlow(Exception):
    pass


class Ctx:
    def __init__(self, trigger_body, seed_outputs=None, mock_state=None, variables=None):
        self.trigger_body = trigger_body
        self.outputs = dict(seed_outputs or {})
        self.response = None
        self.mock_state = mock_state if mock_state is not None else {}
        self.variables = dict(variables or {})
        self.items = {}


def lex(expr):
    tokens = []
    i, n = 0, len(expr)
    while i < n:
        c = expr[i]
        if c.isspace():
            i += 1
            continue
        if c == "'":
            j = i + 1
            buf = []
            while j < n:
                if expr[j] == "'":
                    if j + 1 < n and expr[j + 1] == "'":
                        buf.append("'")
                        j += 2
                        continue
                    break
                buf.append(expr[j])
                j += 1
            if j >= n:
                raise ValueError(f"unterminated string in expression {expr!r}")
            tokens.append(("STRING", "".join(buf)))
            i = j + 1
            continue
        if c in "(),?[]":
            tokens.append((c, c))
            i += 1
            continue
        if c.isdigit() or (c == "-" and i + 1 < n and expr[i + 1].isdigit()):
            j = i + 1
            while j < n and (expr[j].isdigit() or expr[j] == "."):
                j += 1
            tokens.append(("NUMBER", expr[i:j]))
            i = j
            continue
        if c.isalpha() or c == "_":
            j = i + 1
            while j < n and (expr[j].isalnum() or expr[j] == "_"):
                j += 1
            tokens.append(("IDENT", expr[i:j]))
            i = j
            continue
        raise ValueError(f"unexpected character {c!r} at position {i} in {expr!r}")
    return tokens


class Parser:
    def __init__(self, tokens):
        self.tokens = tokens
        self.pos = 0

    def peek(self):
        return self.tokens[self.pos] if self.pos < len(self.tokens) else (None, None)

    def advance(self):
        token = self.peek()
        self.pos += 1
        return token

    def expect(self, kind):
        token = self.advance()
        if token[0] != kind:
            raise ValueError(f"expected {kind}, got {token}")
        return token

    def parse(self):
        node = self.parse_primary()
        node = self.parse_postfix(node)
        return node

    def parse_primary(self):
        kind, value = self.advance()
        if kind == "STRING":
            return ("lit", value)
        if kind == "NUMBER":
            return ("lit", float(value) if "." in value else int(value))
        if kind == "IDENT":
            if value == "true":
                return ("lit", True)
            if value == "false":
                return ("lit", False)
            if value == "null":
                return ("lit", None)
            if self.peek()[0] == "(":
                self.advance()
                args = []
                if self.peek()[0] != ")":
                    args.append(self.parse())
                    while self.peek()[0] == ",":
                        self.advance()
                        args.append(self.parse())
                self.expect(")")
                return ("call", value, args)
            return ("lit", value)
        if kind == "(":
            node = self.parse()
            self.expect(")")
            return node
        raise ValueError(f"unexpected token {(kind, value)}")

    def parse_postfix(self, node):
        while self.peek()[0] == "?":
            self.advance()
            self.expect("[")
            key = self.parse()
            self.expect("]")
            node = ("index", node, key)
        return node


def call_function(name, args, ctx):
    if name == "variables":
        return ctx.variables[args[0]]
    if name == "items":
        return ctx.items[args[0]]
    if name == "item":
        return ctx.items["$item"]
    if name == "triggerBody":
        return ctx.trigger_body
    if name == "triggerOutputs":
        return {"body": ctx.trigger_body, "headers": ctx.mock_state.get("trigger_headers", {})}
    if name == "body":
        out = ctx.outputs.get(args[0])
        return out.get("body") if isinstance(out, dict) else None
    if name == "outputs":
        return ctx.outputs.get(args[0])
    if name == "first":
        return args[0][0] if args[0] else None
    if name == "last":
        return args[0][-1] if args[0] else None
    if name == "length":
        return len(args[0].encode('utf-16-le', errors='surrogatepass')) // 2 if isinstance(args[0], str) else len(args[0])
    if name == "coalesce":
        for value in args:
            if value is not None:
                return value
        return None
    if name == "empty":
        value = args[0]
        return value is None or value == "" or value == [] or value == {}
    if name == "trim":
        value = args[0]
        return value.strip() if isinstance(value, str) else value
    if name == "equals":
        return args[0] == args[1]
    if name == "not":
        return not args[0]
    if name == "and":
        return all(args)
    if name == "or":
        return any(args)
    if name == "greater":
        return args[0] > args[1]
    if name == "greaterOrEquals":
        return args[0] >= args[1]
    if name == "less":
        return args[0] < args[1]
    if name == "lessOrEquals":
        return args[0] <= args[1]
    if name == "if":
        if len(args) != 3:
            raise ValueError(f"if() requires 3 arguments: {args!r}")
        return args[1] if args[0] else args[2]
    if name == "add":
        return args[0] + args[1]
    if name == "sub":
        return args[0] - args[1]
    if name == "mul":
        return args[0] * args[1]
    if name == "div":
        return args[0] // args[1] if all(isinstance(a, int) for a in args) else args[0] / args[1]
    if name == "mod":
        return args[0] % args[1]
    if name == "min":
        return min(args)
    if name == "max":
        return max(args)
    if name == "int":
        return int(args[0])
    if name == "toLower":
        return args[0].lower()
    if name == "split":
        return args[0].split(args[1])
    if name == "join":
        return args[1].join(args[0])
    if name == "substring":
        raw = args[0].encode('utf-16-le', errors='surrogatepass')
        start = args[1] * 2
        end = start + args[2] * 2 if len(args) == 3 else len(raw)
        if start < 0 or end < start or end > len(raw):
            raise ValueError('substring out of bounds')
        return raw[start:end].decode('utf-16-le', errors='surrogatepass')
    if name == "startsWith":
        return args[0].startswith(args[1])
    if name == "endsWith":
        return args[0].endswith(args[1])
    if name == "indexOf":
        return args[0].find(args[1])
    if name == "range":
        return list(range(args[0], args[0] + args[1]))
    if name == "union":
        result = []
        for array in args:
            for item in array:
                if item not in result:
                    result.append(item)
        return result
    if name == "concat":
        return "".join(wdl_string(a) for a in args)
    if name == "json":
        return json.loads(args[0])
    if name == "setProperty":
        return {**args[0], args[1]: args[2]}
    if name == "string":
        return wdl_string(args[0])
    if name == "uriComponent":
        return urllib.parse.quote("" if args[0] is None else str(args[0]), safe="")
    if name == "decodeUriComponent":
        return urllib.parse.unquote(args[0])
    if name == "replace":
        subject, old, new = args
        return subject.replace(old, new)
    if name == "contains":
        return args[1] in args[0]
    if name in ("uriPath", "uriHost", "uriScheme"):
        uri = urllib.parse.urlsplit(args[0])
        return {"uriPath": uri.path, "uriHost": uri.hostname, "uriScheme": uri.scheme}[name]
    if name == "base64":
        raw = args[0] if isinstance(args[0], bytes) else args[0].encode('utf-8')
        return base64.b64encode(raw).decode('ascii')
    if name in ("base64ToString", "base64ToBinary"):
        raw = base64.b64decode(args[0], validate=True)
        return raw.decode('utf-8') if name == 'base64ToString' else raw
    if name == "utcNow":
        return ctx.mock_state.get('utcNow', '2026-09-07T00:00:00Z')
    if name == "ticks":
        value = datetime.datetime.fromisoformat(args[0].replace('Z', '+00:00'))
        delta = value - datetime.datetime(1, 1, 1, tzinfo=datetime.timezone.utc)
        return delta.days * 864000000000 + delta.seconds * 10000000 + delta.microseconds * 10
    raise ValueError(f"unsupported function {name!r}")


def wdl_string(value):
    if value is None:
        return ''
    return value if isinstance(value, str) else json.dumps(value, ensure_ascii=False, separators=(',', ':'))


def eval_node(node, ctx):
    kind = node[0]
    if kind == "lit":
        return node[1]
    if kind == "index":
        base = eval_node(node[1], ctx)
        if base is None:
            return None
        key = eval_node(node[2], ctx)
        if isinstance(base, dict):
            return base.get(key)
        if isinstance(base, list):
            try:
                return base[int(key)]
            except (ValueError, IndexError):
                return None
        return None
    if kind == "call":
        if node[1] == "if":
            args = node[2]
            if len(args) != 3:
                raise ValueError(f"if() requires 3 arguments: {args!r}")
            cond = eval_node(args[0], ctx)
            chosen = args[1] if cond else args[2]
            return eval_node(chosen, ctx)
        return call_function(node[1], [eval_node(a, ctx) for a in node[2]], ctx)
    raise ValueError(f"bad node {node}")


def eval_wdl(expr, ctx):
    tokens = lex(expr)
    parser = Parser(tokens)
    node = parser.parse()
    if parser.pos != len(tokens):
        raise ValueError(f"unexpected trailing tokens {tokens[parser.pos:]} in expression")
    return eval_node(node, ctx)


def eval_value(value, ctx):
    if isinstance(value, str) and value.startswith("@"):
        return eval_wdl(value[1:], ctx)
    return value


def eval_condition(node, ctx):
    if "equals" in node:
        a, b = node["equals"]
        return eval_value(a, ctx) == eval_value(b, ctx)
    if "and" in node:
        return all(eval_condition(n, ctx) for n in node["and"])
    if "or" in node:
        return any(eval_condition(n, ctx) for n in node["or"])
    if "not" in node:
        return not eval_condition(node["not"], ctx)
    raise ValueError(f"bad condition {node}")


def eval_deep(value, ctx):
    if isinstance(value, dict):
        return {k: eval_deep(v, ctx) for k, v in value.items()}
    if isinstance(value, list):
        return [eval_deep(v, ctx) for v in value]
    if isinstance(value, str) and value.startswith("@"):
        return eval_wdl(value[1:], ctx)
    return value


def validate_condition(cond, path):
    if not isinstance(cond, dict):
        raise ValueError(f"{path}: condition must be an object")
    if "equals" in cond:
        if len(cond) != 1 or not isinstance(cond["equals"], list) or len(cond["equals"]) != 2:
            raise ValueError(f"{path}: equals condition must be a 2-item array")
        return
    if "and" in cond:
        if len(cond) != 1 or not isinstance(cond["and"], list) or len(cond["and"]) == 0:
            raise ValueError(f"{path}: and condition must be a non-empty array")
        for item in cond["and"]:
            validate_condition(item, f"{path}.and")
        return
    if "or" in cond:
        if len(cond) != 1 or not isinstance(cond["or"], list) or len(cond["or"]) == 0:
            raise ValueError(f"{path}: or condition must be a non-empty array")
        for item in cond["or"]:
            validate_condition(item, f"{path}.or")
        return
    if "not" in cond:
        if len(cond) != 1:
            raise ValueError(f"{path}: not condition has only one child")
        if not isinstance(cond["not"], dict):
            raise ValueError(f"{path}: not condition child must be an object")
        validate_condition(cond["not"], f"{path}.not")
        return
    raise ValueError(f"{path}: unsupported condition shape {cond!r}")


def validate_action(action, path, sibling_names, seen_names):
    if not isinstance(action, dict):
        raise ValueError(f"{path}: action must be an object")
    if "type" not in action or not isinstance(action["type"], str):
        raise ValueError(f"{path}: action.type must be a string")
    run_after = action.get("runAfter", {})
    if not isinstance(run_after, dict):
        raise ValueError(f"{path}.runAfter must be an object")
    for dep, statuses in run_after.items():
        if not isinstance(dep, str):
            raise ValueError(f"{path}.runAfter has non-string dependency")
        if dep not in sibling_names:
            raise ValueError(f"{path}.runAfter[{dep!r}] must refer to sibling action")
        if not isinstance(statuses, list) or not all(isinstance(s, str) for s in statuses):
            raise ValueError(f"{path}.runAfter[{dep!r}] must be a string array")
    atype = action["type"]
    if atype == "If":
        if "expression" not in action or "actions" not in action or "else" not in action:
            raise ValueError(f"{path}: If action must include expression/actions/else")
        validate_condition(action["expression"], f"{path}.expression")
        if not isinstance(action["actions"], dict):
            raise ValueError(f"{path}.actions must be an object")
        if not isinstance(action["else"], dict) or "actions" not in action["else"]:
            raise ValueError(f"{path}.else must contain actions")
        validate_action_map(action["actions"], f"{path}.actions", seen_names)
        validate_action_map(action["else"]["actions"], f"{path}.else.actions", seen_names)
        return
    if atype in ("Scope", "Foreach", "Until"):
        if "actions" not in action:
            raise ValueError(f"{path}: Scope action must include actions")
        if not isinstance(action["actions"], dict):
            raise ValueError(f"{path}.actions must be an object")
        validate_action_map(action["actions"], f"{path}.actions", seen_names)
        return
    if atype == "Switch":
        for case in action["cases"].values():
            validate_action_map(case["actions"], f"{path}.case", seen_names)
        validate_action_map(action["default"]["actions"], f"{path}.default", seen_names)
        return
    if atype in ("InitializeVariable", "SetVariable", "AppendToArrayVariable", "AppendToStringVariable", "IncrementVariable", "ParseJson", "Query", "Http", "Select"):
        if "inputs" not in action:
            raise ValueError(f"{path}: action must include inputs")
        return
    if atype == "Compose":
        if "inputs" not in action:
            raise ValueError(f"{path}: Compose action must include inputs")
        return
    if atype == "OpenApiConnection":
        if "inputs" not in action:
            raise ValueError(f"{path}: OpenApiConnection action must include inputs")
        return
    if atype == "Response":
        if "inputs" not in action:
            raise ValueError(f"{path}: Response action must include inputs")
        return
    if atype == "Terminate":
        if "inputs" not in action:
            raise ValueError(f"{path}: Terminate action must include inputs")
        return
    raise ValueError(f"{path}: unsupported action type {atype!r}")


def validate_action_map(actions, path="actions", seen_names=None):
    if not isinstance(actions, dict):
        raise ValueError(f"{path} must be an object")
    if seen_names is None:
        seen_names = set()
    sibling_names = set(actions.keys())
    for name, action in actions.items():
        if not isinstance(name, str):
            raise ValueError(f"{path}: action name must be a string")
        if name in seen_names:
            raise ValueError(f"{path}: duplicate action name {name!r}")
        seen_names.add(name)
        validate_action(action, f"{path}.{name}", sibling_names, seen_names)


def run_actions(actions, ctx, mocks, results):
    for name, action in actions.items():
        try:
            run_action(name, action, ctx, mocks, results)
        except (ValueError, TypeError, KeyError, IndexError) as error:
            results[name] = {"status": "Failed", "error": str(error)}
            ctx.outputs[name] = {"statusCode": 500, "body": {}}


def children_status(names, results):
    values = [results.get(name, {}).get('status') for name in names]
    if 'Failed' in values:
        return 'Failed'
    if 'TimedOut' in values:
        return 'TimedOut'
    return 'Succeeded'


def schema_validate(value, schema):
    kind = schema.get('type')
    matches = {
        'object': isinstance(value, dict), 'array': isinstance(value, list), 'string': isinstance(value, str),
        'integer': isinstance(value, int) and not isinstance(value, bool), 'boolean': isinstance(value, bool),
        'null': value is None,
    }
    if kind and not (any(matches.get(option, False) for option in kind) if isinstance(kind, list) else matches.get(kind, False)):
        raise ValueError('ParseJson type mismatch')
    if 'enum' in schema and value not in schema['enum']:
        raise ValueError('ParseJson enum mismatch')
    if isinstance(value, dict):
        if not set(schema.get('required', [])) <= set(value):
            raise ValueError('ParseJson missing field')
        for key, item in value.items():
            if key in schema.get('properties', {}):
                schema_validate(item, schema['properties'][key])
    elif isinstance(value, list):
        for item in value:
            schema_validate(item, schema.get('items', {}))
    elif isinstance(value, str) and len(value) < schema.get('minLength', 0):
        raise ValueError('ParseJson empty string')
    elif isinstance(value, int) and not schema.get('minimum', value) <= value <= schema.get('maximum', value):
        raise ValueError('ParseJson number range')


def run_action(action_name, action_value, ctx, mocks, results):
    for name, action in {action_name: action_value}.items():
        run_after = action.get("runAfter", {})
        should_run = True
        for dep, statuses in run_after.items():
            if results.get(dep, {}).get("status") not in statuses:
                should_run = False
                break
        if not should_run:
            results[name] = {"status": "Skipped"}
            continue

        atype = action["type"]
        if atype == "If":
            branch = action["actions"] if eval_condition(action["expression"], ctx) else action["else"]["actions"]
            run_actions(branch, ctx, mocks, results)
            results[name] = {"status": children_status(branch, results)}
        elif atype == "Scope":
            action_items = list(action["actions"].items())
            child_statuses = []
            for child_name, child_action in action_items:
                run_actions({child_name: child_action}, ctx, mocks, results)
                status = results.get(child_name, {}).get("status")
                child_statuses.append(status)
            if any(s == "Failed" for s in child_statuses):
                status = "Failed"
            elif any(s == "TimedOut" for s in child_statuses):
                status = "TimedOut"
            else:
                status = "Succeeded"
            results[name] = {"status": status}
        elif atype == "Compose":
            ctx.outputs[name] = eval_deep(action["inputs"], ctx)
            results[name] = {"status": "Succeeded"}
        elif atype == "InitializeVariable":
            for entry in action['inputs']['variables']:
                ctx.variables[entry['name']] = eval_deep(entry['value'], ctx)
            results[name] = {'status': 'Succeeded'}
        elif atype in ('SetVariable', 'AppendToArrayVariable', 'AppendToStringVariable', 'IncrementVariable'):
            key = action['inputs']['name']
            value = eval_deep(action['inputs']['value'], ctx)
            if atype == 'SetVariable':
                ctx.variables[key] = value
            elif atype == 'AppendToArrayVariable':
                ctx.variables[key].append(value)
            else:
                ctx.variables[key] += value
            results[name] = {'status': 'Succeeded'}
        elif atype == 'ParseJson':
            value = eval_deep(action['inputs']['content'], ctx)
            value = json.loads(value) if isinstance(value, str) else value
            schema_validate(value, action['inputs']['schema'])
            ctx.outputs[name] = {'body': value}
            results[name] = {'status': 'Succeeded'}
        elif atype == 'Foreach':
            values = eval_deep(action['foreach'], ctx)
            statuses = []
            for value in values:
                ctx.items[name] = value
                run_actions(action['actions'], ctx, mocks, results)
                statuses.append(children_status(action['actions'], results))
            ctx.items.pop(name, None)
            results[name] = {'status': 'Failed' if 'Failed' in statuses else 'TimedOut' if 'TimedOut' in statuses else 'Succeeded'}
        elif atype == 'Until':
            for iteration in range(action['limit']['count']):
                run_actions(action['actions'], ctx, mocks, results)
                status = children_status(action['actions'], results)
                if status != 'Succeeded' or eval_deep(action['expression'], ctx):
                    break
            else:
                status = 'Failed'
            results[name] = {'status': status}
        elif atype == 'Switch':
            value = eval_deep(action['expression'], ctx)
            chosen = next((case['actions'] for case in action['cases'].values() if case['case'] == value), action['default']['actions'])
            run_actions(chosen, ctx, mocks, results)
            results[name] = {'status': children_status(chosen, results)}
        elif atype in ('Query', 'Select'):
            values = eval_deep(action['inputs']['from'], ctx)
            selected = []
            for value in values:
                ctx.items['$item'] = value
                if atype == 'Select':
                    selected.append(eval_deep(action['inputs']['select'], ctx))
                elif eval_deep(action['inputs']['where'], ctx):
                    selected.append(value)
            ctx.items.pop('$item', None)
            ctx.outputs[name] = {'body': selected}
            results[name] = {'status': 'Succeeded'}
        elif atype in ("OpenApiConnection", "Http"):
            request = eval_deep(action["inputs"], ctx)
            outcome = mocks.get(name, {"statusCode": 500})
            if callable(outcome):
                outcome = outcome(name, request, ctx.mock_state)
            if not isinstance(outcome, dict):
                raise ValueError(f"{name}: mock outcome must be an object")
            if outcome.get("timeout"):
                ctx.outputs.pop(name, None)
                results[name] = {"status": "TimedOut", "request": request}
            else:
                status_code = outcome["statusCode"]
                ctx.outputs[name] = {"statusCode": status_code, "body": outcome.get("body", {})}
                results[name] = {
                    "status": "Succeeded" if 200 <= status_code < 300 else "Failed",
                    "statusCode": status_code,
                    "request": request,
                }
        elif atype == "Response":
            ctx.response = {
                "statusCode": action["inputs"]["statusCode"],
                "body": eval_deep(action["inputs"]["body"], ctx),
            }
            results[name] = {"status": "Succeeded"}
        elif atype == "Terminate":
            results[name] = {"status": "Succeeded"}
            raise TerminateFlow()
        else:
            raise ValueError(f"unsupported action type {atype!r}")


def run_graph(actions, trigger_body, mocks, seed_outputs=None, mock_state=None, variables=None):
    ctx = Ctx(trigger_body, seed_outputs, mock_state, variables)
    results = {}
    validate_action_map(actions)
    try:
        run_actions(actions, ctx, mocks, results)
    except TerminateFlow:
        pass
    return ctx.response, results


class ParserAndRuntimeValidationTest(unittest.TestCase):
    def test_if_is_lazy(self):
        self.assertEqual(eval_wdl("if(true, 'ok', unsupported())", Ctx({})), "ok")

    def test_nested_expression_support(self):
        self.assertEqual(eval_wdl("if(equals(trim('A'), 'A'), 'ok', unsupported())", Ctx({})), "ok")

    def test_if_selects_false_branch(self):
        self.assertEqual(eval_wdl("if(false, unsupported(), 'ok')", Ctx({})), "ok")

    def test_trailing_garbage_is_rejected(self):
        with self.assertRaises(ValueError):
            eval_wdl("1 true", Ctx({}))

    def test_strict_parser_rejects_unterminated_strings(self):
        with self.assertRaises(ValueError):
            eval_wdl("decodeUriComponent('A", Ctx({}))

    def test_uri_component_is_percent_encoded(self):
        self.assertEqual(eval_wdl("uriComponent('A B')", Ctx({})), "A%20B")

    def test_validator_rejects_malformed_nested_action_shape(self):
        with self.assertRaises(ValueError):
            run_graph(
                {
                    "Scope_bad": {
                        "type": "Scope",
                        "runAfter": {},
                        "actions": {"Bad": {"type": "UnknownType", "runAfter": {}}},
                    },
                },
                {},
                {},
                seed_outputs={},
            )

    def test_validator_rejects_bad_run_after_shape(self):
        with self.assertRaises(ValueError):
            run_graph(
                {
                    "Compose": {
                        "type": "Compose",
                        "inputs": "ok",
                        "runAfter": {"Other": "Succeeded"},
                    }
                },
                {},
                {},
            )

    def test_validator_rejects_nested_condition_errors(self):
        with self.assertRaises(ValueError):
            run_graph(
                {
                    "If_bad": {
                        "type": "If",
                        "expression": {"or": [{"equals": [1, 2]}, "bad"]},
                        "actions": {},
                        "else": {"actions": {}},
                        "runAfter": {},
                    },
                },
                {},
                {},
            )

    def test_validator_rejects_duplicate_action_names(self):
        with self.assertRaises(ValueError):
            run_graph(
                {
                    "Scope_a": {
                        "type": "Scope",
                        "actions": {
                            "Shared": {"type": "Compose", "inputs": "a"},
                        },
                    },
                    "Scope_b": {
                        "type": "Scope",
                        "actions": {
                            "Shared": {"type": "Compose", "inputs": "b"},
                        },
                    },
                },
                {},
                {},
            )

    def test_validator_rejects_run_after_cross_scope_dependency(self):
        with self.assertRaises(ValueError):
            run_graph(
                {
                    "Scope_parent": {
                        "type": "Scope",
                        "actions": {
                            "Inner": {"type": "Compose", "inputs": "x", "runAfter": {"Outer": ["Succeeded"]}},
                        },
                    },
                    "Outer": {
                        "type": "Compose",
                        "inputs": "outer",
                        "runAfter": {},
                    },
                },
                {},
                {},
            )

    def test_scope_runs_followup_actions_with_failed_dependency(self):
        response, results = run_graph(
            {
                "Scope_fail": {
                    "type": "Scope",
                    "actions": {
                        "First": {
                            "type": "OpenApiConnection",
                            "inputs": {},
                            "runAfter": {},
                        },
                        "Second": {
                            "type": "Compose",
                            "inputs": "ok",
                            "runAfter": {"First": ["Failed"]},
                        },
                    },
                }
            },
            {},
            {},
        )
        self.assertIsNone(response)
        self.assertEqual(results["First"]["status"], "Failed")
        self.assertEqual(results["Second"]["status"], "Succeeded")
        self.assertEqual(results["Scope_fail"]["status"], "Failed")


if __name__ == "__main__":
    unittest.main()
