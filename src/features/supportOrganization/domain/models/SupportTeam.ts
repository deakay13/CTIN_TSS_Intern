import { TeamRegion } from '../../constants';

export interface ISupportTeam {
  id: string;
  teamCode: string;
  teamName: string;
  region: TeamRegion;
  description?: string;
  status: 'Active' | 'Inactive';
  createdDate: string;
  modifiedDate: string;
}
