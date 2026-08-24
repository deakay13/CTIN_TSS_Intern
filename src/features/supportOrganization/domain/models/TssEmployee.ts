import { TssRole } from '../../constants';

export interface ITssEmployee {
  id: string;
  employeeId: string;
  upn: string;
  displayName: string;
  email: string;
  phone?: string;
  jobTitle: string;
  departmentId: string;
  departmentName: string;
  isTssAllocated: boolean;
  tssRole: TssRole;
  status: 'Active' | 'Inactive';
  region?: string;
  createdDate: string;
  modifiedDate: string;
}

