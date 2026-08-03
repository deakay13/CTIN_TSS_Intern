import { PrincipalType } from './Principal';

export interface PermissionAssignment {
  id: number | string;
  principalKey: string;
  principalType: PrincipalType;
  permissionSetId: number | string;
  permissionSetCode: string;
  dataScopeJson: string;
  isActive: boolean;
}
