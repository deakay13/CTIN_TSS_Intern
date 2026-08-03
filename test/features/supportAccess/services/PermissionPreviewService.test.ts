import { PermissionPreviewService } from '../../../../src/features/supportAccess/services/PermissionPreviewService';
import {
  IM365GroupMembershipProvider,
  ISupportTeamMembershipProvider,
  ITssUserDirectoryProvider,
} from '../../../../src/features/supportAccess/domain/models';

describe('PermissionPreviewService', () => {
  it('stops before loading the target when the viewer lacks adm.permission.view', async () => {
    const directory: ITssUserDirectoryProvider = { findByUpn: jest.fn() };
    const service = new PermissionPreviewService(
      { getActions: jest.fn().mockResolvedValue([]) } as any,
      { getPermissionSets: jest.fn().mockResolvedValue([]) } as any,
      {
        getAllAssignments: jest.fn().mockResolvedValue([]),
        getAssignmentsByPrincipals: jest.fn().mockResolvedValue([]),
        getPreviewAssignments: jest.fn().mockResolvedValue({ knownPrincipalAssignments: [], activeM365Assignments: [] }),
      } as any,
      directory,
      { getActiveTeamsForUser: jest.fn().mockResolvedValue([]) } as ISupportTeamMembershipProvider,
      { getGroupsForUser: jest.fn().mockResolvedValue({ status: 'unavailable', reason: 'tenant-permission-not-configured', groupIds: [] }) } as IM365GroupMembershipProvider,
    );

    await expect(service.preview({ viewerEmail: 'viewer@ctin.vn', targetUpn: 'target@ctin.vn' }))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(directory.findByUpn).not.toHaveBeenCalled();
  });

  it('returns known User sources and marks M365-dependent actions indeterminate', async () => {
    const service = new PermissionPreviewService(
      { getActions: jest.fn().mockResolvedValue([{ actionCode: 'ticket.read' }, { actionCode: 'ticket.create' }]) } as any,
      { getPermissionSets: jest.fn().mockResolvedValue([
        { id: 1, permissionSetCode: 'VIEWER', title: '', actionCodes: ['adm.permission.view'] },
        { id: 2, permissionSetCode: 'TARGET', title: '', actionCodes: ['ticket.read'] },
        { id: 3, permissionSetCode: 'M365_ONLY', title: '', actionCodes: ['ticket.create'] },
      ]) } as any,
      {
        getAllAssignments: jest.fn().mockResolvedValue([{ id: 1, principalKey: 'viewer@ctin.vn', principalType: 'User', permissionSetCode: 'VIEWER', isActive: true }]),
        getAssignmentsByPrincipals: jest.fn().mockResolvedValue([{ id: 1, principalKey: 'viewer@ctin.vn', principalType: 'User', permissionSetCode: 'VIEWER', dataScopeJson: '{"scopeType":"All"}', isActive: true }]),
        getPreviewAssignments: jest.fn().mockResolvedValue({
          knownPrincipalAssignments: [{ id: 2, principalKey: 'target@ctin.vn', principalType: 'User', permissionSetCode: 'TARGET', dataScopeJson: '{"scopeType":"All"}', isActive: true }],
          activeM365Assignments: [{ id: 3, principalKey: 'group-id', principalType: 'M365Group', permissionSetCode: 'M365_ONLY', dataScopeJson: '{"scopeType":"All"}', isActive: true }],
        }),
      } as any,
      { findByUpn: jest.fn().mockResolvedValue({ id: '2', email: 'target@ctin.vn', displayName: 'Nguyễn Văn An', status: 'active' }) },
      { getActiveTeamsForUser: jest.fn().mockResolvedValue([]) },
      { getGroupsForUser: jest.fn().mockResolvedValue({ status: 'unavailable', reason: 'tenant-permission-not-configured', groupIds: [] }) },
    );

    const result = await service.preview({ viewerEmail: 'viewer@ctin.vn', targetUpn: 'target@ctin.vn' });

    expect(result.rows.find((row) => row.actionCode === 'ticket.read')?.decision).toBe('granted');
    expect(result.rows.find((row) => row.actionCode === 'ticket.create')?.decision).toBe('indeterminate');
    expect(result.coverageWarnings).toHaveLength(1);
  });
});
