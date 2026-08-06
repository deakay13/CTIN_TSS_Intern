import { IPermissionAssignmentRepository } from '../interfaces';
import { PermissionAssignment } from '../../domain/models';
import {
  ADM_COORDINATOR_SET_CODE,
  ADM_TEAM_LEAD_SET_CODE,
  DATA_SCOPE_TYPES,
  SYSTEM_ADMIN_SET_CODE,
} from '../../constants';

export class MockPermissionAssignmentRepository implements IPermissionAssignmentRepository {
  private assignments: PermissionAssignment[] = [
    {
      id: 1,
      principalKey: 'admin@ctin.vn',
      principalType: 'User',
      permissionSetId: 1,
      permissionSetCode: SYSTEM_ADMIN_SET_CODE,
      dataScopeJson: JSON.stringify({ scopeType: DATA_SCOPE_TYPES.ALL }),
      isActive: true
    },
    {
      id: 2,
      principalKey: 'coordinator@ctin.vn',
      principalType: 'User',
      permissionSetId: 2,
      permissionSetCode: ADM_COORDINATOR_SET_CODE,
      dataScopeJson: JSON.stringify({ scopeType: DATA_SCOPE_TYPES.ALL }),
      isActive: true
    },
    {
      id: 3,
      principalKey: 'teamlead@ctin.vn',
      principalType: 'User',
      permissionSetId: 3,
      permissionSetCode: ADM_TEAM_LEAD_SET_CODE,
      dataScopeJson: JSON.stringify({ scopeType: DATA_SCOPE_TYPES.ALL }),
      isActive: true
    },
    {
      id: 4,
      principalKey: 'agent@ctin.vn',
      principalType: 'User',
      permissionSetId: 4,
      permissionSetCode: 'TKT_AGENT',
      dataScopeJson: JSON.stringify({ scopeType: DATA_SCOPE_TYPES.REGION, keys: ['MB', 'MN'] }),
      isActive: true
    }
  ];


  public async getAssignmentsByPrincipals(principalKeys: string[]): Promise<PermissionAssignment[]> {
    const normalizedKeys = principalKeys.map(k => (k || '').trim().toLowerCase());
    return this.assignments.filter(
      a => a.isActive && normalizedKeys.includes(a.principalKey.trim().toLowerCase())
    );
  }

  public async getPreviewAssignments(principalKeys: string[]): Promise<{
    knownPrincipalAssignments: PermissionAssignment[];
    activeM365Assignments: PermissionAssignment[];
  }> {
    return {
      knownPrincipalAssignments: await this.getAssignmentsByPrincipals(principalKeys),
      activeM365Assignments: this.assignments.filter(
        (assignment) => assignment.isActive && assignment.principalType === 'M365Group'
      ),
    };
  }

  public async getAllAssignments(): Promise<PermissionAssignment[]> {
    return [...this.assignments];
  }

  public async createAssignment(
    assignment: Omit<PermissionAssignment, 'id'>
  ): Promise<PermissionAssignment> {
    const newId = this.assignments.length + 1;
    const newRecord: PermissionAssignment = { ...assignment, id: newId };
    this.assignments.push(newRecord);
    return newRecord;
  }

  public async updateAssignment(
    id: number | string,
    updates: Partial<PermissionAssignment>
  ): Promise<PermissionAssignment> {
    const index = this.assignments.findIndex(a => String(a.id) === String(id));
    if (index < 0) {
      throw new Error('Bản ghi phân quyền không tồn tại');
    }
    const updated = { ...this.assignments[index], ...updates, id: this.assignments[index].id };
    this.assignments[index] = updated;
    return { ...updated };
  }

  public async deactivateAssignment(id: number | string): Promise<void> {
    const found = this.assignments.find(a => String(a.id) === String(id));
    if (found) {
      found.isActive = false;
    }
  }
}
