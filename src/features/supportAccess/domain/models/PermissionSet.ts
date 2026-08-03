export interface PermissionSet {
  id: number | string;
  permissionSetCode: string;
  title: string;
  description?: string;
  actionCodes: string[];
}
