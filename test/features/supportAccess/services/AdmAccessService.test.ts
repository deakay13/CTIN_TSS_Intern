import { AdmAccessService } from '../../../../src/features/supportAccess/services/AdmAccessService';
import { AuthorizationService } from '../../../../src/features/supportAccess/services/AuthorizationService';
import {
  MockPermissionActionRepository,
  MockPermissionAssignmentRepository,
  MockPermissionSetRepository,
} from '../../../../src/features/supportAccess/repositories/mock';

describe('AdmAccessService', () => {
  const createService = (teams: string[] = []): AdmAccessService => new AdmAccessService(
    new AuthorizationService(
      new MockPermissionActionRepository(),
      new MockPermissionSetRepository(),
      new MockPermissionAssignmentRepository(),
    ),
    {
      getActiveTeamsForUser: async () => teams.map((key) => ({
        key,
        type: 'SupportTeam' as const,
        displayName: key,
        status: 'active' as const,
      })),
    },
  );

  it('grants System Admin the complete canonical ADM action set', async () => {
    const access = await createService().resolve('admin@ctin.vn');

    expect(access.canManageRoles).toBe(true);
    expect(access.canPreviewPermissions).toBe(true);
    expect(access.canReadEmployees).toBe(true);
    expect(access.canManageTeams).toBe(true);
    expect(access.canEvaluateRouting).toBe(true);
    expect(access.canManageEmailExclusions).toBe(true);
  });

  it('resolves coordinator and team lead actions from their Permission Set assignments', async () => {
    const service = createService();
    const coordinator = await service.resolve('coordinator@ctin.vn');
    const teamLead = await service.resolve('teamlead@ctin.vn');

    expect(coordinator.canReadEmployees).toBe(true);
    expect(coordinator.canSynchronizeEmployees).toBe(true);
    expect(coordinator.canManageTeams).toBe(true);
    expect(coordinator.canManageRouting).toBe(true);
    expect(coordinator.canPreviewPermissions).toBe(true);
    expect(coordinator.canManageEmailExclusions).toBe(true);
    expect(coordinator.canManageRoles).toBe(false);
    expect(teamLead.canEvaluateRouting).toBe(true);
    expect(teamLead.canReadEmployees).toBe(false);
    expect(teamLead.canManageEmailExclusions).toBe(false);
  });

  it('uses active Support Team assignments and does not resolve M365 memberships', async () => {
    const actionRepo = new MockPermissionActionRepository();
    const setRepo = new MockPermissionSetRepository();
    const assignmentRepo = new MockPermissionAssignmentRepository();
    await assignmentRepo.createAssignment({
      principalKey: 'TEAM_A',
      principalType: 'SupportTeam',
      permissionSetId: 3,
      permissionSetCode: 'ADM_TEAM_LEAD',
      dataScopeJson: '{"scopeType":"All"}',
      isActive: true,
    });
    await assignmentRepo.createAssignment({
      principalKey: 'group-a',
      principalType: 'M365Group',
      permissionSetId: 3,
      permissionSetCode: 'ADM_TEAM_LEAD',
      dataScopeJson: '{"scopeType":"All"}',
      isActive: true,
    });
    const service = new AdmAccessService(
      new AuthorizationService(actionRepo, setRepo, assignmentRepo),
      {
        getActiveTeamsForUser: async () => [{
          key: 'TEAM_A', type: 'SupportTeam', displayName: 'Nhóm A', status: 'active',
        }],
      },
    );

    const access = await service.resolve('member@ctin.vn');
    expect(access.canEvaluateRouting).toBe(true);
    expect(access.context.m365GroupIds).toEqual([]);
  });
});
