import { SharePointTeamScopeReferenceRepository } from '@features/supportOrganization/repositories/SharePointTeamScopeReferenceRepository';

describe('SharePointTeamScopeReferenceRepository', () => {
  afterEach(() => jest.restoreAllMocks());

  it('reads taxonomy with exact lookup select/expand and returns canonical active lineages', async () => {
    const legacyLookup = { getRegionOptions: jest.fn() } as any;
    const repository = new SharePointTeamScopeReferenceRepository({} as any, legacyLookup);
    const getAllItems = jest.spyOn(repository as any, 'getAllItems').mockImplementation(async (listTitle: string) => {
      switch (listTitle) {
        case 'TSS_Domains':
          return [
            { Id: 1, Title: 'Hạ tầng', DomainCode: 'INFRA', SortOrder: 2, IsActive: true },
            { Id: 2, Title: 'Lĩnh vực cũ', DomainCode: 'OLD', SortOrder: 1, IsActive: false },
          ];
        case 'TSS_Specializations':
          return [
            { Id: 11, Title: 'Hệ điều hành', SpecializationCode: ' sys-srv-os ', DomainId: { Id: 1 }, SortOrder: 2, IsActive: true },
            { Id: 12, Title: 'Cũ', SpecializationCode: 'OLD-SPECIALIZATION', DomainId: { Id: 2 }, SortOrder: 1, IsActive: false },
          ];
        case 'TSS_Technologies':
          return [
            { Id: 21, Title: 'Linux', TechnologyCode: 'sys-srv-os-linux', SpecializationId: { Id: 11 }, SortOrder: 3, IsActive: true },
            { Id: 22, Title: 'Legacy', TechnologyCode: 'OLD-TECH', SpecializationId: { Id: 12 }, SortOrder: 1, IsActive: false },
          ];
        default:
          return [];
      }
    });

    const snapshot = await repository.getActiveTaxonomy();

    expect(snapshot).toEqual({
      domains: [{ id: 1, key: 'INFRA', text: 'Hạ tầng' }],
      specializations: [{ id: 11, key: 'SYS-SRV-OS', text: 'Hệ điều hành', domainId: 1, domainCode: 'INFRA' }],
      technologies: [{
        id: 21, key: 'SYS-SRV-OS-LINUX', text: 'Linux', specializationId: 11,
        specializationCode: 'SYS-SRV-OS', domainCode: 'INFRA',
      }],
    });
    expect(getAllItems).toHaveBeenCalledWith('TSS_Domains', expect.objectContaining({
      select: ['Id', 'Title', 'DomainCode', 'SortOrder', 'IsActive'],
    }));
    expect(getAllItems).toHaveBeenCalledWith('TSS_Specializations', expect.objectContaining({
      select: ['Id', 'Title', 'SpecializationCode', 'DomainId/Id', 'SortOrder', 'IsActive'],
      expand: ['DomainId'],
    }));
    expect(getAllItems).toHaveBeenCalledWith('TSS_Technologies', expect.objectContaining({
      select: ['Id', 'Title', 'TechnologyCode', 'SpecializationId/Id', 'SortOrder', 'IsActive'],
      expand: ['SpecializationId'],
    }));
  });

  it('rejects active taxonomy records with a missing or inactive parent', async () => {
    const repository = new SharePointTeamScopeReferenceRepository({} as any, {} as any);
    jest.spyOn(repository as any, 'getAllItems').mockImplementation(async (listTitle: string) => {
      if (listTitle === 'TSS_Domains') return [];
      if (listTitle === 'TSS_Specializations') {
        return [{ Id: 11, Title: 'Mồ côi', SpecializationCode: 'ORPHAN', DomainId: { Id: 99 }, SortOrder: 1, IsActive: true }];
      }
      return [];
    });

    await expect(repository.getActiveTaxonomy()).rejects.toThrow('TSS_Specializations');
  });

  it('resolves active taxonomy codes case-insensitively and returns the canonical code', async () => {
    const repository = new SharePointTeamScopeReferenceRepository({} as any, {} as any);
    jest.spyOn(repository, 'getActiveTaxonomy').mockResolvedValue({
      domains: [{ id: 1, key: 'INFRA', text: 'Hạ tầng' }],
      specializations: [{ id: 11, key: 'SYS-SRV-OS', text: 'Hệ điều hành', domainId: 1, domainCode: 'INFRA' }],
      technologies: [{
        id: 21, key: 'SYS-SRV-OS-LINUX', text: 'Linux', specializationId: 11,
        specializationCode: 'SYS-SRV-OS', domainCode: 'INFRA',
      }],
    });

    await expect(repository.resolveActiveTaxonomyValue('Specialization', ' sys-srv-os '))
      .resolves.toMatchObject({ key: 'SYS-SRV-OS' });
    await expect(repository.resolveActiveTaxonomyValue('Technology', 'missing'))
      .resolves.toBeNull();
  });
});
