import { SharePointDataScopeCatalogSearchProvider } from '../../../../src/features/supportAccess/repositories/SharePointDataScopeCatalogSearchProvider';

describe('SharePointDataScopeCatalogSearchProvider', () => {
  const createRepository = (): SharePointDataScopeCatalogSearchProvider =>
    new SharePointDataScopeCatalogSearchProvider({} as never);

  it('queries active teams by key or name and maps the next page token', async () => {
    const repository = createRepository();
    const getItems = jest.spyOn(repository, 'getItems').mockResolvedValue({
      items: [{ TeamCode: 'TEAM_NORTH_L1', TeamName: 'Đội L1 miền Bắc', Region: 'North' }],
      nextLink: 'https://site/_api/next-page',
    });

    await expect(repository.search('Team', 'north')).resolves.toEqual({
      items: [{
        key: 'TEAM_NORTH_L1',
        label: 'Đội L1 miền Bắc',
        description: 'Khu vực: Miền Bắc',
      }],
      continuationToken: 'https://site/_api/next-page',
    });

    expect(getItems).toHaveBeenCalledWith('TSS_SupportTeams', {
      select: ['TeamCode', 'TeamName', 'Region', 'IsActive'],
      filter: "IsActive eq true and (startswith(TeamCode,'north') or startswith(TeamName,'north'))",
      top: 30,
    }, undefined);
  });

  it('escapes search text and includes the customer lookup for active projects', async () => {
    const repository = createRepository();
    const getItems = jest.spyOn(repository, 'getItems').mockResolvedValue({ items: [] });

    await repository.search('Project', "O'Hara");

    expect(getItems).toHaveBeenCalledWith('TSS_Projects', {
      select: ['ProjectCode', 'ProjectName', 'CustomerId/CustomerName', 'Status'],
      expand: ['CustomerId'],
      filter: "Status eq 'Active' and (startswith(ProjectCode,'O''Hara') or startswith(ProjectName,'O''Hara'))",
      top: 30,
    }, undefined);
  });

  it('continues an existing search with the supplied next link', async () => {
    const repository = createRepository();
    const getItemsByUrl = jest.spyOn(repository, 'getItemsByUrl').mockResolvedValue({
      items: [{ CustomerCode: 'CTIN', CustomerName: 'CTIN', Region: 'North' }],
    });

    await expect(repository.search('Customer', 'ctin', 'https://site/_api/next-page')).resolves.toEqual({
      items: [{ key: 'CTIN', label: 'CTIN', description: 'Khu vực: Miền Bắc' }],
    });

    expect(getItemsByUrl).toHaveBeenCalledWith('https://site/_api/next-page', undefined);
  });

  it('resolves only active canonical keys once and reports unavailable keys', async () => {
    const repository = createRepository();
    jest.spyOn(repository, 'getItems').mockResolvedValue({
      items: [{ TeamCode: 'TEAM_A', TeamName: 'Đội A', Region: 'South' }],
    });

    await expect(repository.resolveKeys('Team', [' team_a ', 'TEAM_A', 'MISSING'])).resolves.toEqual({
      items: [{ key: 'TEAM_A', label: 'Đội A', description: 'Khu vực: Miền Nam' }],
      unavailableKeys: ['MISSING'],
    });
  });
});
