"""Bounded read-only catalog loading for the OAuth pilot."""
from build_package import SITE, branch, get, literal
from dispatch_common import choose, compose, each, secure, variable

VARIABLES = {'AuthData': ('object', {}), 'AuthRows': ('array', []), 'AuthNext': ('string', ''),
    'AuthPages': ('integer', 0), 'AuthReads': ('integer', 3), 'AuthInvalid': ('boolean', False),
    'AuthPrincipals': ('array', []), 'AuthGranted': ('array', [])}


def invalid():
    return variable('AuthInvalid', True)


def query(source, where):
    return secure({'type': 'Query', 'inputs': {'from': '@' + source, 'where': '@' + where}})


def bounded_read(name, uri):
    return choose("and(not(variables('AuthInvalid')), less(variables('AuthReads'), 80))", branch(
        ('Count_' + name, variable('AuthReads', 1, 'IncrementVariable')),
        (name, get(uri)),
    ), {'Budget_' + name: invalid()})


def catalog(key, name, select, expand='', filter_expr=None):
    prefix = f"_api/web/lists/getbytitle('{name}')/items?"
    uri = prefix + '$select=' + select + ('&$expand=' + expand if expand else '') + '&$top=200&$orderby=Id'
    if filter_expr:
        uri = '@concat(' + literal(uri + '&$filter=') + ', uriComponent(' + filter_expr + '))'
    return {'key': key, 'prefix': SITE + '/' + prefix, 'uri': uri}


def catalog_actions(catalogs):
    current = "items('Load_auth_catalogs')"
    next_link = "coalesce(body('Read_auth_catalog_page')?['d']?['__next'], '')"
    page = branch(
        ('Read_auth_catalog_with_budget', bounded_read('Read_auth_catalog_page', "@variables('AuthNext')")),
        ('Parse_auth_catalog_rows', secure({'type': 'ParseJson', 'inputs': {
            'content': "@body('Read_auth_catalog_page')?['d']?['results']",
            'schema': {'type': 'array', 'items': {'type': 'object'}}}})),
        ('Append_auth_catalog_rows', each("body('Parse_auth_catalog_rows')", {
            'Append_auth_catalog_row': variable('AuthRows', "@items('Append_auth_catalog_rows')", 'AppendToArrayVariable')})),
        ('Check_auth_next_link', choose(f"or(empty({next_link}), startsWith({next_link}, {current}?['prefix']))",
            no={'Reject_auth_next_link': invalid()})),
        ('Advance_auth_page', variable('AuthNext', '@if(empty(' + next_link + "), '', substring(" + next_link + ', ' + str(len(SITE) + 1) + '))')),
        ('Count_auth_page', variable('AuthPages', 1, 'IncrementVariable')),
    )
    return branch(
        ('Auth_catalog_requests', compose(catalogs)),
        ('Load_auth_catalogs', each("outputs('Auth_catalog_requests')", branch(
            ('Reset_auth_rows', variable('AuthRows', [])),
            ('Start_auth_pages', variable('AuthNext', '@' + current + "?['uri']")),
            ('Reset_auth_page_count', variable('AuthPages', 0)),
            ('Read_auth_pages', {'type': 'Until', 'expression': "@or(empty(variables('AuthNext')), variables('AuthInvalid'), greaterOrEquals(variables('AuthPages'), 20))",
                'limit': {'count': 20, 'timeout': 'PT2M'}, 'actions': page}),
            ('Check_auth_pages_complete', choose("empty(variables('AuthNext'))", no={'Reject_incomplete_auth_pages': invalid()})),
            ('Compose_auth_catalog', compose("@setProperty(variables('AuthData'), " + current + "?['key'], variables('AuthRows'))")),
            ('Store_auth_catalog', variable('AuthData', "@outputs('Compose_auth_catalog')")),
        ))),
    )
