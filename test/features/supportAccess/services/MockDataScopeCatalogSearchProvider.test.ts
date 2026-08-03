import { MockDataScopeCatalogSearchProvider } from '../../../../src/features/supportAccess/services/MockDataScopeCatalogSearchProvider';

describe('MockDataScopeCatalogSearchProvider', () => {
  const provider = new MockDataScopeCatalogSearchProvider({
    Team: [
      { key: 'TEAM_NORTH_L1', label: 'Đội L1 miền Bắc', description: 'Miền Bắc' },
      { key: 'TEAM_SOUTH_L1', label: 'Đội L1 miền Nam', description: 'Miền Nam' },
    ],
    Project: [
      { key: 'PRJ_TSS_01', label: 'Dự án TSS 01' },
      { key: 'PRJ_TSS_02', label: 'Dự án TSS 02' },
    ],
    Customer: [{ key: 'CTIN', label: 'CTIN' }],
  }, 1);

  it('returns the first matching page and an opaque continuation token', async () => {
    await expect(provider.search('Project', 'tss')).resolves.toEqual({
      items: [{ key: 'PRJ_TSS_01', label: 'Dự án TSS 01' }],
      continuationToken: '1',
    });
  });

  it('finds values by normalized key or label', async () => {
    await expect(provider.search('Team', ' north ')).resolves.toEqual({
      items: [{ key: 'TEAM_NORTH_L1', label: 'Đội L1 miền Bắc', description: 'Miền Bắc' }],
    });
  });

  it('returns canonical region keys and reports unavailable keys when resolving', async () => {
    await expect(provider.resolveKeys('Region', [' north ', 'MISSING'])).resolves.toEqual({
      items: [{ key: 'North', label: 'Miền Bắc' }],
      unavailableKeys: ['MISSING'],
    });
  });

  it('provides a non-empty catalog for the ADM mock runtime', async () => {
    const runtimeProvider = new MockDataScopeCatalogSearchProvider();

    await expect(runtimeProvider.search('Customer', 'ctin')).resolves.toEqual({
      items: [{ key: 'CTIN', label: 'Công ty CTIN', description: 'Miền Bắc' }],
    });
  });
});
