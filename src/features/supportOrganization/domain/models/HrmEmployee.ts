export interface IHrmEmployeeSnapshot {
  employeeId: string;
  upn: string;
  displayName: string;
  email: string;
  jobTitle: string;
  departmentId: string;
  departmentName: string;
  employmentStatus: 'Active' | 'OnLeave' | 'Resigned';
  workLocation?: string;
  region?: string;
}

