import { PrincipalResolver } from '../../../../../src/features/supportAccess/domain/evaluators/PrincipalResolver';
import { ISupportTeamRepository } from '../../../../../src/features/supportOrganization/repositories/ISupportTeamRepository';
import { SupportTeamRepositoryMock } from '../../../../../src/features/supportOrganization/repositories/mocks/SupportTeamRepositoryMock';
import { ITssEmployeeRepository } from '../../../../../src/features/supportOrganization/repositories/ITssEmployeeRepository';
import { TssEmployeeRepositoryMock } from '../../../../../src/features/supportOrganization/repositories/mocks/TssEmployeeRepositoryMock';

describe('PrincipalResolver RBAC Integration for SupportTeam', () => {
  it('should include SupportTeam principal keys for active team members', async () => {
    const empRepo: ITssEmployeeRepository = new TssEmployeeRepositoryMock();
    const teamRepo: ISupportTeamRepository = new SupportTeamRepositoryMock();

    const emp = await empRepo.getByUpn('lead.hn@ctin.vn');
    expect(emp).toBeDefined();

    const resolver = new PrincipalResolver(teamRepo);
    const principals = await resolver.resolvePrincipalsForUser(emp!.upn, emp!.employeeId);

    expect(principals).toContain('User:lead.hn@ctin.vn');
    expect(principals).toContain('SupportTeam:TEAM_NET_HN');
  });
});
