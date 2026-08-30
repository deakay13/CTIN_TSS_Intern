import { ITeamScope, ScopeType } from './TeamScope';

export interface ITicketRoutingContext {
  region?: string;
  domainKey?: string;
  customerKey?: string;
  projectKey?: string;
  technologyKey?: string;
  specializationKey?: string;
  slaKey?: string;
  severity?: string;
}

export interface ITeamMatchScore {
  teamId: string;
  teamCode: string;
  teamName: string;
  totalScore: number;
  highestPriority: number;
  /** Present for results calculated by the ADM routing matcher. */
  effectiveScopeType?: ScopeType;
  /** Present for results calculated by the ADM routing matcher. */
  precedenceRank?: number;
  /** Identity aliases of members whose capability exactly matches the Ticket. */
  eligibleMemberIds?: string[];
  /** Number of distinct team members represented by eligibleMemberIds. */
  eligibleMemberCount?: number;
  matchedScopes: ITeamScope[];
  matchReasons: string[];
}

export interface ITeamRoutingResult {
  suggestedTeam?: ITeamMatchScore;
  rankedTeams: ITeamMatchScore[];
  isConflict: boolean;
  requiresManualDispatch: boolean;
  conflictReason?: string;
}
