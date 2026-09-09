"""Small WDL builders shared by the content and provider stages."""

from build_package import SITE, branch, function, literal, get
from dispatch_claim import MSG, result_stop

THREAD = "body('Get_thread')?['d']"
TICKET = "body('Get_ticket')?['d']"
PROFILE = "body('Get_sender_profile')?['d']"
ARCHIVE_ROOT = "/sites/ho-tro-ky-thuat/TSS_TicketCommunicationArchive"
CUSTOMER_MAILBOX = "flow.erp@ctin.vn"
MAX_FILE_SIZE = 20 * 1024 * 1024


def secure(action):
    # WDL variable/control actions do not support secureData. Compose/ParseJson/
    # Response hide their outputs through Secure Inputs, not Secure Outputs.
    kind = action['type']
    if kind in {'Compose', 'ParseJson', 'Response'}:
        properties = ['inputs']
    elif kind in {'Request', 'OpenApiConnection', 'Http', 'Query'}:
        properties = ['inputs', 'outputs']
    elif kind in {'InitializeVariable', 'SetVariable', 'AppendToArrayVariable',
                  'AppendToStringVariable', 'IncrementVariable', 'DecrementVariable'}:
        return action
    else:
        raise ValueError('Review secureData support for action type: ' + kind)
    action.setdefault('runtimeConfiguration', {})['secureData'] = {'properties': properties}
    return action


def compose(value):
    return secure({"type": "Compose", "inputs": value})


def variable(name, value, operation="SetVariable"):
    # The cloud designer treats a literal empty Value as a missing required input.
    if operation == "SetVariable" and value == "":
        value = "@string('')"
    return secure({"type": operation, "inputs": {"name": name, "value": value}})


def choose(expression, yes=None, no=None):
    return {"type": "If", "expression": {"and": [{"equals": ["@" + expression, True]}]},
            "actions": yes or {}, "else": {"actions": no or {}}}


def guard(name, expression, code="TKT_COMM_ARCHIVE_WARNING", status=400):
    return choose(expression, no=result_stop(name, status, "Failed", "Failed", code))


def each(expression, actions):
    return {"type": "Foreach", "foreach": "@" + expression, "actions": actions,
            "runtimeConfiguration": {"concurrency": {"repetitions": 1}}}


def parsed_array(expression, item_schema):
    content = "@" + function("if", f"empty(coalesce({expression}, ''))", literal("[]"), expression)
    return secure({"type": "ParseJson", "inputs": {"content": content,
        "schema": {"type": "array", "items": item_schema}}})


def file_metadata(path):
    uri = "@" + function("concat", literal("_api/web/GetFileByServerRelativePath(decodedurl='"),
        function("uriComponent", function("replace", path, literal("'"), literal("''"))),
        literal("')?$select=Length,ServerRelativeUrl,Exists"))
    return get(uri)


def file_content(path):
    # Connector file paths are relative to its configured site, beginning at the library.
    return secure({"type": "OpenApiConnection", "inputs": {
        "parameters": {"dataset": SITE, "path": "@" + function("substring", path, f"length(uriPath({literal(SITE)}))"),
                       "inferContentType": False},
        "host": {"apiId": "/providers/Microsoft.PowerApps/apis/shared_sharepointonline",
                 "connectionName": "shared_sharepointonline", "operationId": "GetFileContentByPath"},
    }})


def email_valid(address):
    # Same ASCII and Unicode whitespace set as JavaScript's \s, and the policy's one-@/domain-dot rule.
    whitespace = [" ", "\t", "\r", "\n", "\v", "\f", "\u00a0", "\u1680", "\u2028", "\u2029", "\u202f", "\u205f", "\u3000", "\ufeff"]
    whitespace += [chr(value) for value in range(0x2000, 0x200b)]
    domain = f"last(split({address}, '@'))"
    interior = f"substring({domain}, min(1, length({domain})), max(0, sub(length({domain}), 2)))"
    return function("and", f"equals(length(split({address}, '@')), 2)",
        f"not(empty(first(split({address}, '@'))))", f"contains({interior}, '.')",
        *[f"not(contains({address}, {literal(char)}))" for char in whitespace])


def sanitize_actions(prefix, expression, segment=False):
    """Mirror CommunicationArtifactPolicy, including grouped invalid characters and dots.

    Three scratch variables are initialized once at flow root. Call only in sequential loops.
    The result is outputs('<prefix>_safe').
    """
    leaf = f"outputs('{prefix}_leaf')"
    char = f"outputs('{prefix}_char')"
    forbidden = '~"#%&*:<>?/\\{|}'
    bad = branch(
        (prefix + "_append_bad_once", choose("not(variables('SanitizeBad'))",
            {prefix + "_bad_dash": variable("Sanitized", "-", "AppendToStringVariable")})),
        (prefix + "_bad_true", variable("SanitizeBad", True)),
        (prefix + "_bad_dot_false", variable("SanitizeDot", False)),
    )
    good = branch(
        (prefix + "_append_good_once", choose(f"not(and(equals({char}, '.'), variables('SanitizeDot')))",
            {prefix + "_good_char": variable("Sanitized", "@" + char, "AppendToStringVariable")})),
        (prefix + "_good_bad_false", variable("SanitizeBad", False)),
        (prefix + "_good_dot", variable("SanitizeDot", f"@equals({char}, '.')")),
    )
    trimmed = "trim(variables('Sanitized'))"
    safe = f"if(empty({trimmed}), 'attachment', substring({trimmed}, 0, min(length({trimmed}), 120)))"
    if segment:
        safe = function("replace", safe, literal("."), literal("-"))
    raw_leaf = function("last", function("split", function("replace", f"coalesce({expression}, '')", literal("\\"), literal("/")), literal("/")))
    return branch(
        (prefix + "_leaf", compose("@" + function("if", f"empty({raw_leaf})", literal("attachment"), raw_leaf))),
        (prefix + "_reset", variable("Sanitized", "")),
        (prefix + "_reset_bad", variable("SanitizeBad", False)),
        (prefix + "_reset_dot", variable("SanitizeDot", False)),
        (prefix + "_characters", each(f"range(0, length({leaf}))", branch(
            (prefix + "_char", compose(f"@substring({leaf}, items('{prefix}_characters'), 1)")),
            (prefix + "_replace", choose(f"contains({literal(forbidden)}, {char})", bad, good)),
        ))),
        (prefix + "_safe", compose("@" + safe)),
    )
