import { 
  PermissionAction, 
  PermissionSet, 
  PermissionAssignment, 
  EffectiveDataScopeExpression, 
  Principal 
} from '../../../../src/features/supportAccess/domain/models';

describe('Domain Models Contract Tests', () => {
  it('should instantiate valid PermissionAction', () => {
    const action: PermissionAction = {
      id: 1,
      actionCode: 'ticket.read',
      title: 'Đọc thông tin Ticket',
      category: 'TKT'
    };
    expect(action.actionCode).toBe('ticket.read');
  });

  it('should support the RMA permission action category', () => {
    const action: PermissionAction = {
      id: 2,
      actionCode: 'rma.read',
      title: 'Xem hồ sơ RMA',
      category: 'RMA'
    };
    expect(action.category).toBe('RMA');
  });

  it('should instantiate valid EffectiveDataScopeExpression with sources', () => {
    const scopeExpr: EffectiveDataScopeExpression = {
      isSystemAdmin: false,
      all: false,
      keyedScopes: {
        Region: ['MB', 'MN']
      },
      dynamicScopes: ['Assigned'],
      sources: [
        {
          assignmentId: 10,
          principalType: 'User',
          principalKey: 'admin@ctin.vn',
          permissionSetCode: 'TKT_AGENT',
          grantedScopeType: 'Region',
          grantedKeys: ['MB', 'MN']
        }
      ],
      issues: []
    };
    expect(scopeExpr.keyedScopes.Region).toEqual(['MB', 'MN']);
    expect(scopeExpr.sources.length).toBe(1);
  });
});
