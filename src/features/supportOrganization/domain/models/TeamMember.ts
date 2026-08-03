import { TeamMemberRole } from '../../constants';

export interface ITeamMember {
  id: string;
  teamId: string;
  employeeId: string;
  roleInTeam: TeamMemberRole;
  status: 'Active' | 'Inactive';
  joinedDate: string;
}
