import { TeamRegion } from '../../constants';

export interface ISupportTeam {
  id: string;
  teamCode: string;
  teamName: string;
  /** @deprecated Historical value only; never a routing constraint. */
  region?: TeamRegion;
  description?: string;
  status: 'Active' | 'Inactive';
  createdDate: string;
  modifiedDate: string;
}
