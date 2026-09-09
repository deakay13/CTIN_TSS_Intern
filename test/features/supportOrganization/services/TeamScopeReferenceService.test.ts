import { TeamScopeReferenceService } from '../../../../src/features/supportOrganization/services/TeamScopeReferenceService';
import { MockTeamScopeReferenceRepository } from '../../../../src/features/supportOrganization/repositories/MockTeamScopeReferenceRepository';

describe('TeamScopeReferenceService', () => {
  let service: TeamScopeReferenceService;

  beforeEach(() => {
    service = new TeamScopeReferenceService(new MockTeamScopeReferenceRepository());
  });

  it('loads active Specialization and Technology options from the canonical ADM taxonomy', async () => {
    await expect(service.loadOptions('Domain')).resolves.toEqual([
      { key: 'INFRA', text: 'Hạ tầng' },
      { key: 'APPLICATION', text: 'Ứng dụng' },
    ]);
    await expect(service.loadOptions('DomainRouting')).resolves.toEqual([
      { key: 'INFRA', text: 'Hạ tầng' },
      { key: 'APPLICATION', text: 'Ứng dụng' },
    ]);
    await expect(service.loadOptions('Specialization')).resolves.toEqual([
      { key: 'SYS-SRV-OS', text: 'Hệ điều hành máy chủ' },
      { key: 'APP-ERP', text: 'Ứng dụng ERP' },
    ]);
    await expect(service.loadOptions('Technology')).resolves.toEqual([
      { key: 'SYS-SRV-OS-LINUX', text: 'Linux' },
      { key: 'APP-ERP-SAP', text: 'SAP' },
    ]);
  });

  it('returns the canonical taxonomy code before a routing scope is saved', async () => {
    await expect(service.canonicalizeScopeValue('Domain', ' infra '))
      .resolves.toBe('INFRA');
    await expect(service.canonicalizeScopeValue('DomainRouting', ' infra '))
      .resolves.toBe('INFRA');
    await expect(service.canonicalizeScopeValue('Specialization', ' sys-srv-os '))
      .resolves.toBe('SYS-SRV-OS');
    await expect(service.canonicalizeScopeValue('Technology', 'app-erp-sap'))
      .resolves.toBe('APP-ERP-SAP');
  });

  it('rejects an inactive or unknown taxonomy value with a domain-specific message', async () => {
    await expect(service.canonicalizeScopeValue('Domain', 'unknown'))
      .rejects.toThrow('Lĩnh vực không tồn tại hoặc đã ngừng hoạt động.');
    await expect(service.canonicalizeScopeValue('DomainRouting', 'unknown'))
      .rejects.toThrow('Lĩnh vực không tồn tại hoặc đã ngừng hoạt động.');
    await expect(service.canonicalizeScopeValue('Specialization', 'unknown'))
      .rejects.toThrow('Chuyên môn không tồn tại hoặc đã ngừng hoạt động.');
    await expect(service.canonicalizeScopeValue('Technology', 'unknown'))
      .rejects.toThrow('Công nghệ không tồn tại hoặc đã ngừng hoạt động.');
  });

  it('keeps legacy scope values and canonicalizes Region aliases', async () => {
    await expect(service.canonicalizeScopeValue('Project', ' PRJ-01 ')).resolves.toBe('PRJ-01');
    await expect(service.canonicalizeScopeValue('Region', 'north')).resolves.toBe('Miền Bắc');
    await expect(service.canonicalizeScopeValue('Default', 'ignored')).resolves.toBeUndefined();
  });
});
