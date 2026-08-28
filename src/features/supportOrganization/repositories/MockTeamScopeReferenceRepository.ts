import type {
  ITeamScopeReferenceOption,
  ITeamScopeTaxonomySnapshot,
  TeamScopeLegacyType,
  TeamScopeTaxonomyOption,
  TeamScopeTaxonomyType,
} from '../domain/models/TeamScopeReference';
import type { ITeamScopeReferenceRepository } from './ITeamScopeReferenceRepository';

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export class MockTeamScopeReferenceRepository implements ITeamScopeReferenceRepository {
  private readonly taxonomy: ITeamScopeTaxonomySnapshot = {
    domains: [
      { id: 1, key: 'INFRA', text: 'Hạ tầng' },
      { id: 2, key: 'APPLICATION', text: 'Ứng dụng' },
    ],
    specializations: [
      { id: 11, key: 'SYS-SRV-OS', text: 'Hệ điều hành máy chủ', domainId: 1, domainCode: 'INFRA' },
      { id: 12, key: 'APP-ERP', text: 'Ứng dụng ERP', domainId: 2, domainCode: 'APPLICATION' },
    ],
    technologies: [
      { id: 21, key: 'SYS-SRV-OS-LINUX', text: 'Linux', specializationId: 11, specializationCode: 'SYS-SRV-OS', domainCode: 'INFRA' },
      { id: 22, key: 'APP-ERP-SAP', text: 'SAP', specializationId: 12, specializationCode: 'APP-ERP', domainCode: 'APPLICATION' },
    ],
  };

  public async getLegacyOptions(scopeType: TeamScopeLegacyType): Promise<ReadonlyArray<ITeamScopeReferenceOption>> {
    return [{ key: `${scopeType.toUpperCase()}-1`, text: `${scopeType} mẫu` }];
  }

  public async getActiveTaxonomy(): Promise<ITeamScopeTaxonomySnapshot> {
    return clone(this.taxonomy);
  }

  public async resolveActiveTaxonomyValue(
    scopeType: TeamScopeTaxonomyType,
    code: string,
  ): Promise<TeamScopeTaxonomyOption | null> {
    const snapshot = await this.getActiveTaxonomy();
    const normalizedCode = code.trim().toUpperCase();
    if (scopeType === 'Domain') {
      return snapshot.domains.find((item) => item.key === normalizedCode) || null;
    }
    if (scopeType === 'Specialization') {
      return snapshot.specializations.find((item) => item.key === normalizedCode) || null;
    }
    return snapshot.technologies.find((item) => item.key === normalizedCode) || null;
  }
}
