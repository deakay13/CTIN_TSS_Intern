export interface PermissionAction {
  id: number | string;
  actionCode: string;
  title: string;
  category: 'TKT' | 'ADM' | 'MDM' | 'SLA' | 'FRM' | 'REP' | 'INT' | 'RMA';
}
