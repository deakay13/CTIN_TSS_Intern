import { ITeamScope } from './TeamScope';

export interface ITicketRoutingContext {
  region?: string;
  customerKey?: string;
  projectKey?: string;
  technologyKey?: string;
  slaKey?: string;
  severity?: string;
}

export interface ITeamMatchScore {
  teamId: string;
  teamCode: string;
  teamName: string;
  totalScore: number;
  highestPriority: number;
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
