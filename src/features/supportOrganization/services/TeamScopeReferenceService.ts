import type { ScopeType } from '../domain/models/TeamScope';
import type {
  ITeamScopeReferenceOption,
  ITeamScopeTaxonomySnapshot,
  TeamScopeLegacyType,
  TeamScopeTaxonomyType,
} from '../domain/models/TeamScopeReference';
import { normalizeTeamRegionKey } from '../constants';
import type { ITeamScopeReferenceRepository } from '../repositories/ITeamScopeReferenceRepository';

export class TeamScopeReferenceService {
  public constructor(private readonly repository: ITeamScopeReferenceRepository) {}

  public async loadOptions(scopeType: ScopeType): Promise<ReadonlyArray<ITeamScopeReferenceOption>> {
    switch (scopeType) {
      case 'Default':
        return [];
      case 'Domain': {
        const taxonomy = await this.loadTaxonomy();
        return taxonomy.domains.map(({ key, text }) => ({ key, text }));
      }
      case 'Specialization': {
        const taxonomy = await this.loadTaxonomy();
        return taxonomy.specializations.map(({ key, text }) => ({ key, text }));
      }
      case 'Technology': {
        const taxonomy = await this.loadTaxonomy();
        return taxonomy.technologies.map(({ key, text }) => ({ key, text }));
      }
      default:
        return this.repository.getLegacyOptions(scopeType as TeamScopeLegacyType);
    }
  }

  public async loadTaxonomy(): Promise<ITeamScopeTaxonomySnapshot> {
    return this.repository.getActiveTaxonomy();
  }

  public async canonicalizeScopeValue(scopeType: ScopeType, value?: string): Promise<string | undefined> {
    if (scopeType === 'Default') {
      return undefined;
    }

    if (scopeType === 'Region') {
      return normalizeTeamRegionKey(value);
    }

    const trimmedValue = value?.trim();
    if (scopeType !== 'Domain' && scopeType !== 'Specialization' && scopeType !== 'Technology') {
      return trimmedValue;
    }

    const resolved = await this.repository.resolveActiveTaxonomyValue(
      scopeType as TeamScopeTaxonomyType,
      trimmedValue || '',
    );
    if (resolved) {
      return resolved.key;
    }

    throw new Error(
      scopeType === 'Domain'
        ? 'Lĩnh vực không tồn tại hoặc đã ngừng hoạt động.'
        : scopeType === 'Specialization'
          ? 'Chuyên môn không tồn tại hoặc đã ngừng hoạt động.'
          : 'Công nghệ không tồn tại hoặc đã ngừng hoạt động.',
    );
  }
}
