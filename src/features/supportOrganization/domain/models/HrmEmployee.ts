export interface IHrmEmployeeSnapshot {
  employeeId: string;
  upn: string;
  displayName: string;
  email: string;
  phone?: string;
  jobTitle: string;
  departmentId: string;
  departmentName: string;
  employmentStatus: 'Active' | 'OnLeave' | 'Resigned' | 'Retired' | 'Probation';
  workLocation?: string;
  region?: string;
}

