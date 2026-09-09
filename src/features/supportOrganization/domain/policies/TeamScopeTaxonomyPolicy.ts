import type { ITeamScope, ScopeType } from '../models/TeamScope';
import type { ITeamScopeTaxonomySnapshot } from '../models/TeamScopeReference';

export interface ITeamScopeTaxonomySelection {
  domainKey: string;
  specializationKey: string;
  technologyKey: string;
}

export interface IResolvedTeamScopeTaxonomy {
  scopeType: ScopeType;
  scopeValueKey: string;
}

const normalizeCode = (value?: string): string => (value || '').trim().toUpperCase();

/**
 * Resolves and restores the unified Domain/Specialization/Technology form
 * selection against the active ADM taxonomy. One selection always yields the
 * single most-specific existing scope type/value pair, and hydration always
 * rebuilds the full parent chain from a persisted scope so an edit never
 * displays a partial or mismatched lineage.
 */
export class TeamScopeTaxonomyPolicy {
  public static isTechnical(scopeType: ScopeType): boolean {
    return scopeType === 'Technology' || scopeType === 'Specialization' || scopeType === 'DomainRouting';
  }

  public static resolveSelection(
    selection: ITeamScopeTaxonomySelection,
    taxonomy: ITeamScopeTaxonomySnapshot,
  ): IResolvedTeamScopeTaxonomy {
    const domainCode = normalizeCode(selection.domainKey);
    if (!domainCode) {
      throw new Error('Vui lòng chọn Lĩnh vực trước khi lưu quy tắc.');
    }
    const domain = taxonomy.domains.find((item) => normalizeCode(item.key) === domainCode);
    if (!domain) {
      throw new Error('Lĩnh vực đã chọn không tồn tại hoặc đã ngừng hoạt động.');
    }

    const specializationCode = normalizeCode(selection.specializationKey);
    const technologyCode = normalizeCode(selection.technologyKey);

    if (!specializationCode) {
      if (technologyCode) {
        throw new Error('Vui lòng chọn Chuyên môn trước khi chọn Công nghệ.');
      }
      return { scopeType: 'DomainRouting', scopeValueKey: domain.key };
    }

    const specialization = taxonomy.specializations.find((item) => normalizeCode(item.key) === specializationCode);
    if (!specialization || specialization.domainId !== domain.id) {
      throw new Error('Chuyên môn đã chọn không thuộc Lĩnh vực đã chọn hoặc đã ngừng hoạt động.');
    }

    if (!technologyCode) {
      return { scopeType: 'Specialization', scopeValueKey: specialization.key };
    }

    const technology = taxonomy.technologies.find((item) => normalizeCode(item.key) === technologyCode);
    if (!technology || technology.specializationId !== specialization.id) {
      throw new Error('Công nghệ đã chọn không thuộc Chuyên môn/Lĩnh vực đã chọn hoặc đã ngừng hoạt động.');
    }

    return { scopeType: 'Technology', scopeValueKey: technology.key };
  }

  public static hydrateSelection(
    scope: Pick<ITeamScope, 'scopeType' | 'scopeValueKey'>,
    taxonomy: ITeamScopeTaxonomySnapshot,
  ): ITeamScopeTaxonomySelection {
    const value = normalizeCode(scope.scopeValueKey);
    if (!value) {
      throw new Error('Quy tắc không có giá trị hợp lệ để khôi phục Lĩnh vực/Chuyên môn/Công nghệ.');
    }

    if (scope.scopeType === 'DomainRouting') {
      const domain = taxonomy.domains.find((item) => normalizeCode(item.key) === value);
      if (!domain) {
        throw new Error('Lĩnh vực của quy tắc này không còn tồn tại hoặc đã ngừng hoạt động trong danh mục.');
      }
      return { domainKey: domain.key, specializationKey: '', technologyKey: '' };
    }

    if (scope.scopeType === 'Specialization') {
      const specialization = taxonomy.specializations.find((item) => normalizeCode(item.key) === value);
      if (!specialization) {
        throw new Error('Chuyên môn của quy tắc này không còn tồn tại hoặc đã ngừng hoạt động trong danh mục.');
      }
      return { domainKey: specialization.domainCode, specializationKey: specialization.key, technologyKey: '' };
    }

    if (scope.scopeType === 'Technology') {
      const technology = taxonomy.technologies.find((item) => normalizeCode(item.key) === value);
      if (!technology) {
        throw new Error('Công nghệ của quy tắc này không còn tồn tại hoặc đã ngừng hoạt động trong danh mục.');
      }
      return {
        domainKey: technology.domainCode,
        specializationKey: technology.specializationCode,
        technologyKey: technology.key,
      };
    }

    throw new Error('Loại phạm vi này không thuộc nhóm Lĩnh vực/Chuyên môn/Công nghệ.');
  }
}
