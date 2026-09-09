/**
 * A team's routing coverage is derived from the active capability matrix of
 * its active members. The Domain relationship is retained on each
 * specialization for internal taxonomy validation, but is deliberately not
 * a team-level constraint or a displayed Team Scope.
 */
export interface ITeamRoutingCoverageSpecialization {
  /** Each row keeps the specialization/region pair from actual capabilities. */
  readonly region: string;
  readonly id: number;
  readonly code: string;
  readonly name: string;
  /** Internal lineage used by routing; do not render as a team scope. */
  readonly domainId: number;
  readonly memberCount: number;
  readonly projects: readonly ITeamRoutingCoverageProject[];
  readonly appliesToAllProjects: boolean;
}

export interface ITeamRoutingCoverageProject {
  readonly id?: number;
  readonly code: string;
  readonly name?: string;
}

/** Domain-only records are separate from specialization coverage. */
export interface ITeamRoutingCoverageDomain {
  readonly id: number;
  readonly name: string;
  readonly region: string;
  readonly memberCount: number;
  readonly projects: readonly ITeamRoutingCoverageProject[];
  readonly appliesToAllProjects: boolean;
}

export interface ITeamRoutingCoverage {
  readonly teamId: string;
  readonly teamCode: string;
  readonly activeMemberCount: number;
  readonly activeCapabilityCount: number;
  readonly specializations: readonly ITeamRoutingCoverageSpecialization[];
  readonly domains?: readonly ITeamRoutingCoverageDomain[];
  readonly projects: readonly ITeamRoutingCoverageProject[];
  /** True when at least one active capability has no project restriction. */
  readonly appliesToAllProjects: boolean;
}
