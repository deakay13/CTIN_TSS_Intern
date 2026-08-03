import { DataScopeConfigValidator } from '../../../../src/features/supportAccess/domain/policies/DataScopeConfigValidator';

describe('DataScopeConfigValidator', () => {
  it.each(['All', 'Own', 'Assigned', 'Participating'])(
    'accepts dynamic/all scope %s without keys',
    (scopeType) => {
      const result = DataScopeConfigValidator.parse(JSON.stringify({ scopeType }));
      expect(result).toEqual({ isValid: true, config: { scopeType } });
    }
  );

  it.each(['Region', 'Team', 'Project', 'Customer'])(
    'accepts keyed scope %s and normalizes keys',
    (scopeType) => {
      const result = DataScopeConfigValidator.parse(JSON.stringify({
        scopeType,
        keys: [' KEY_A ', 'key_a', 'KEY_B'],
      }));
      expect(result).toEqual({
        isValid: true,
        config: { scopeType, keys: ['KEY_A', 'KEY_B'] },
      });
    }
  );

  it.each([
    ['', 'EMPTY_JSON'],
    ['INVALID_JSON', 'INVALID_JSON'],
    ['{"all":true}', 'UNKNOWN_SCOPE_TYPE'],
    ['{"scopeType":"Technology","keys":["IP"]}', 'UNKNOWN_SCOPE_TYPE'],
    ['{"scopeType":"Team"}', 'MISSING_KEYS'],
    ['{"scopeType":"Region","keys":[]}', 'MISSING_KEYS'],
    ['{"scopeType":"Own","keys":["X"]}', 'UNEXPECTED_KEYS'],
  ])('rejects %s with %s', (json, expectedCode) => {
    const result = DataScopeConfigValidator.parse(json);
    expect(result.isValid).toBe(false);
    expect((result as { issue: { code: string } }).issue.code).toBe(expectedCode);
  });

  it('logs JSON diagnostics when the configured value is HTML instead of JSON', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const htmlValue = '<div class="ExternalClass">&#123;&quot;scopeType&quot;:&quot;All&quot;&#125;</div>';

    DataScopeConfigValidator.parse(htmlValue);

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"event": "ADM_DATA_SCOPE_JSON_PARSE_FAILED"'));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"looksLikeHtml": true'));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"containsHtmlEntities": true'));
    warn.mockRestore();
  });
});
