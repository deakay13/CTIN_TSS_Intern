export const EMPLOYEE_CAPABILITY_REGIONS = ["Miền Bắc", "Miền Trung", "Miền Nam", "Toàn quốc"] as const;
export const EMPLOYEE_CAPABILITY_LEVELS = ["L1", "L2", "L3"] as const;
export const EMPLOYEE_CAPABILITY_ROLES = ["Engineer", "SeniorEngineer", "Support", "DomainLead"] as const;

export type EmployeeCapabilityRegion = typeof EMPLOYEE_CAPABILITY_REGIONS[number];
export type EmployeeCapabilityLevel = typeof EMPLOYEE_CAPABILITY_LEVELS[number];
export type EmployeeCapabilityRole = typeof EMPLOYEE_CAPABILITY_ROLES[number];

export interface IEmployeeCapabilityEmployeeReference {
  readonly id: number;
  readonly title: string;
  readonly employeeCode?: string;
  readonly isActive: boolean;
}

export interface IEmployeeCapabilityDomainReference {
  readonly id: number;
  readonly title: string;
  readonly isActive: boolean;
}

export interface IEmployeeCapabilitySpecializationReference {
  readonly id: number;
  readonly code: string;
  readonly title: string;
  readonly domainId: number;
  readonly isActive: boolean;
}

export interface IEmployeeCapabilityProjectReference {
  readonly id: number;
  readonly code: string;
  readonly title: string;
  readonly isActive: boolean;
}

export interface IEmployeeCapabilityProjectPage {
  readonly items: readonly IEmployeeCapabilityProjectReference[];
  readonly nextLink?: string;
}

export interface IEmployeeCapabilityBatchRowDraft {
  readonly domainId: number;
  readonly specializationId: number;
  readonly maxSupportLevel: EmployeeCapabilityLevel;
  readonly capabilityRole: EmployeeCapabilityRole;
}

export interface IEmployeeCapabilityBatchDraft {
  readonly employeeId: number;
  readonly rows: readonly IEmployeeCapabilityBatchRowDraft[];
  readonly region: EmployeeCapabilityRegion;
  readonly projectId?: number;
  readonly effectiveFrom: string;
  readonly effectiveTo?: string;
  readonly isActive: boolean;
}

export interface IEmployeeCapabilityCreateInput {
  readonly draft: IEmployeeCapabilityDraft;
  readonly capabilityKey: string;
}

export interface IEmployeeCapabilityDraft {
  readonly employeeId: number;
  readonly specializationId: number;
  readonly region: EmployeeCapabilityRegion;
  readonly maxSupportLevel: EmployeeCapabilityLevel;
  readonly capabilityRole: EmployeeCapabilityRole;
  readonly projectId?: number;
  readonly effectiveFrom: string;
  readonly effectiveTo?: string;
  readonly isActive: boolean;
}

export interface IEmployeeCapability extends IEmployeeCapabilityDraft {
  readonly id: number;
  readonly capabilityKey: string;
  readonly employeeTitle: string;
  readonly specializationTitle: string;
  readonly specializationCode: string;
  readonly domainId: number;
  readonly domainTitle: string;
  readonly projectTitle?: string;
  readonly projectCode?: string;
}

export type IEmployeeCapabilityMutableFields = Pick<
  IEmployeeCapabilityDraft,
  "maxSupportLevel" | "effectiveFrom" | "effectiveTo" | "isActive"
>;

export interface IEmployeeCapabilitySnapshot {
  readonly capabilities: readonly IEmployeeCapability[];
  readonly employees: readonly IEmployeeCapabilityEmployeeReference[];
  readonly domains: readonly IEmployeeCapabilityDomainReference[];
  readonly specializations: readonly IEmployeeCapabilitySpecializationReference[];
  readonly projects: readonly IEmployeeCapabilityProjectReference[];
}
