import type { ScopeType } from './TeamScope';

export interface ITeamScopeReferenceOption {
  key: string;
  text: string;
}

export interface ITeamScopeDomainOption extends ITeamScopeReferenceOption {
  id: number;
}

export interface ITeamScopeSpecializationOption extends ITeamScopeReferenceOption {
  id: number;
  domainId: number;
  domainCode: string;
}

export interface ITeamScopeTechnologyOption extends ITeamScopeReferenceOption {
  id: number;
  specializationId: number;
  specializationCode: string;
  domainCode: string;
}

export interface ITeamScopeTaxonomySnapshot {
  domains: ReadonlyArray<ITeamScopeDomainOption>;
  specializations: ReadonlyArray<ITeamScopeSpecializationOption>;
  technologies: ReadonlyArray<ITeamScopeTechnologyOption>;
}

export type TeamScopeTaxonomyType = Extract<ScopeType, 'Domain' | 'Specialization' | 'Technology'>;
export type TeamScopeLegacyType = Exclude<ScopeType, 'Default' | TeamScopeTaxonomyType>;
export type TeamScopeTaxonomyOption =
  | ITeamScopeDomainOption
  | ITeamScopeSpecializationOption
  | ITeamScopeTechnologyOption;
