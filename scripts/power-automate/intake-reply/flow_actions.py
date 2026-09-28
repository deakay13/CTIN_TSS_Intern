"""Small WDL builders for the existing Outlook/SharePoint connections."""
import json
import re
SITE = "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat"
ARCHIVE = "TSS_TicketCommunicationArchive"
AUTH = "@parameters('$authentication')"


def chain(**actions):
    previous = None
    for name, action in actions.items():
        action['runAfter'] = {previous: ['Succeeded']} if previous else {}
        previous = name
    return actions


def compose(value):
    return dict(type='Compose', inputs=value)


def setvar(name, value):
    return dict(type='SetVariable', inputs=dict(name=name, value=value))


def append(name, value):
    return dict(type='AppendToArrayVariable', inputs=dict(name=name, value=value))


def condition(expression, yes, no=None):
    return dict(type='If', expression=expression, actions=yes, **{'else': {'actions': no or {}}})


def fail(code):
    return dict(type='Terminate', inputs={'runStatus': 'Failed', 'runError': {
        'code': code, 'message': 'Needs review. No new Intake was created. Inspect correlation and retry after resolution.'}})


def guard(expression, code):
    return condition(expression, {}, {'Needs_review_' + code: fail(code)})


def connector(operation, parameters, outlook=False):
    api = 'office365' if outlook else 'sharepointonline'
    connection = 'shared_office365-1' if outlook else 'shared_sharepointonline'
    return dict(type='OpenApiConnection', inputs={
        'parameters': parameters, 'host': {
            'apiId': '/providers/Microsoft.PowerApps/apis/shared_' + api,
            'connectionName': connection, 'operationId': operation}, 'authentication': AUTH})


def http(method, uri, body=None, etag=None):
    headers = {'Accept': 'application/json;odata=nometadata', 'Content-Type': 'application/json;odata=nometadata'}
    if etag is not None:
        headers.update({'IF-MATCH': etag, 'X-HTTP-Method': 'MERGE'})
    params = {'dataset': SITE, 'parameters/method': method, 'parameters/uri': uri, 'parameters/headers': headers}
    if body is not None:
        params['parameters/body'] = '@string(' + value_expression(body) + ')'
    return connector('HttpRequest', params)


def value_expression(value):
    """Keep numeric expressions numeric when serializing the REST JSON body."""
    if isinstance(value, dict):
        result = "json('{}')"
        for key, child in value.items():
            result = f"setProperty({result},'{key}',{value_expression(child)})"
        return result
    if isinstance(value, list):
        return 'createArray(' + ','.join(map(value_expression, value)) + ')' if value else "json('[]')"
    if isinstance(value, str):
        if value.startswith('@') and not value.startswith('@{'):
            return value[1:]
        parts = re.split(r'(@\{[^{}]+\})', value)
        expressions = [part[2:-1] if part.startswith('@{') else "'" + part.replace("'", "''") + "'" for part in parts if part]
        return 'concat(' + ','.join(expressions) + ')' if len(expressions) > 1 else (expressions[0] if expressions else "''")
    return json.dumps(value)


def items(list_name, select, filter_text, top=100, expand=None, order=None):
    # Encode OData query values at runtime, including quotes already escaped by quote().
    uri = f"_api/web/lists/getByTitle('{list_name}')/items?$select={select}&$top={top}"
    if expand:
        uri += '&$expand=' + expand
    if order:
        uri += '&$orderby=' + order.replace(' ', '%20')
    uri += '&$filter=@{uriComponent(' + filter_text + ')}'
    return http('GET', uri)


def quote(expr):
    return "replace(" + expr + ",decodeUriComponent('%27'),decodeUriComponent('%27%27'))"


def odata_eq(field, expression):
    return "concat('" + field + " eq ',decodeUriComponent('%27')," + quote(expression) + ",decodeUriComponent('%27'))"


def complete(action):
    return "and(empty(body('" + action + "')?['@odata.nextLink']),empty(body('" + action + "')?['odata.nextLink']))"


def loop(source, actions):
    return dict(type='Foreach', foreach=source, actions=actions,
                runtimeConfiguration={'concurrency': {'repetitions': 1}})


def post(list_name, body):
    return http('POST', f"_api/web/lists/getByTitle('{list_name}')/items", body)


def patch(list_name, id_expr, body, etag='*'):
    return http('POST', f"_api/web/lists/getByTitle('{list_name}')/items(@{{{id_expr}}})", body, etag)
