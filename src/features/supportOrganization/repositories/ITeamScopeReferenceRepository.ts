import type {
  ITeamScopeReferenceOption,
  ITeamScopeTaxonomySnapshot,
  TeamScopeLegacyType,
  TeamScopeTaxonomyOption,
  TeamScopeTaxonomyType,
} from '../domain/models/TeamScopeReference';

export interface ITeamScopeReferenceRepository {
  getLegacyOptions(scopeType: TeamScopeLegacyType): Promise<ReadonlyArray<ITeamScopeReferenceOption>>;
  getActiveTaxonomy(): Promise<ITeamScopeTaxonomySnapshot>;
  resolveActiveTaxonomyValue(
    scopeType: TeamScopeTaxonomyType,
    code: string,
  ): Promise<TeamScopeTaxonomyOption | null>;
}
