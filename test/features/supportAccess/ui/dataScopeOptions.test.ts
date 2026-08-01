import { DATA_SCOPE_PRESETS } from '../../../../src/features/supportAccess/ui/dataScopeOptions';

describe('DATA_SCOPE_PRESETS', () => {
  it('exposes the eight canonical scopes in the agreed order', () => {
    expect(DATA_SCOPE_PRESETS.map((preset) => preset.scopeType)).toEqual([
      'All', 'Region', 'Team', 'Project', 'Customer', 'Own', 'Assigned', 'Participating',
    ]);
  });

  it('uses the correct labels for Assigned and Participating', () => {
    expect(DATA_SCOPE_PRESETS.find((item) => item.scopeType === 'Assigned')?.label)
      .toBe('Ticket được giao cho tôi');
    expect(DATA_SCOPE_PRESETS.find((item) => item.scopeType === 'Participating')?.label)
      .toBe('Ticket tôi tham gia');
  });

  it('stores canonical JSON for every preset', () => {
    DATA_SCOPE_PRESETS.forEach((preset) => {
      expect(JSON.parse(preset.value).scopeType).toBe(preset.scopeType);
    });
  });
});
