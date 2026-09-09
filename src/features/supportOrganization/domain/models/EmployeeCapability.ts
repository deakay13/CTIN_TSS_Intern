export const EMPLOYEE_CAPABILITY_REGIONS = ["Miền Bắc", "Miền Trung", "Miền Nam", "Toàn quốc"] as const;
export const EMPLOYEE_CAPABILITY_LEVELS = ["L1", "L2", "L3"] as const;
export const EMPLOYEE_CAPABILITY_ROLES = ["Engineer", "SeniorEngineer", "Support", "DomainLead", "Specialist"] as const;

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

export interface IEmployeeCapabilityTechnologyReference {
  readonly id: number;
  readonly code: string;
  readonly title: string;
  readonly specializationId: number;
  readonly isActive: boolean;
}

export interface IEmployeeCapabilityBatchRowDraft {
  readonly domainId: number;
  readonly specializationId?: number;
  readonly technologyId?: number;
  readonly maxSupportLevel: EmployeeCapabilityLevel;
}

export type IEmployeeCapabilityImportOutcome = "new" | "duplicate" | "invalid";

export interface IEmployeeCapabilityImportIssue {
  readonly rowNumber: number;
  readonly message: string;
}

export interface IEmployeeCapabilityImportPreviewRow {
  readonly rowNumber: number;
  readonly employeeCode: string;
  readonly employeeTitle: string;
  readonly domainTitle: string;
  readonly specializationCode?: string;
  readonly specializationTitle?: string;
  readonly technologyCode?: string;
  readonly technologyTitle?: string;
  readonly maxSupportLevel: EmployeeCapabilityLevel;
  readonly region: EmployeeCapabilityRegion;
  readonly effectiveFrom: string;
  readonly effectiveTo?: string;
  readonly status: "Hoạt động" | "Ngừng hoạt động";
  readonly outcome: IEmployeeCapabilityImportOutcome;
  readonly issues: readonly IEmployeeCapabilityImportIssue[];
  readonly draft?: IEmployeeCapabilityDraft;
}

export interface IEmployeeCapabilityImportPreview {
  readonly totalRows: number;
  readonly newRows: number;
  readonly duplicateRows: number;
  readonly errorRows: number;
  readonly rows: readonly IEmployeeCapabilityImportPreviewRow[];
}

export interface IEmployeeCapabilityImportArtifact {
  readonly fileName: string;
  readonly mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  readonly bytes: Uint8Array;
}

export interface IEmployeeCapabilityBatchDraft {
  readonly employeeId: number;
  readonly rows: readonly IEmployeeCapabilityBatchRowDraft[];
  readonly region: EmployeeCapabilityRegion;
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
  /** Legacy specialization-only callers may omit this; new records persist it. */
  readonly domainId?: number;
  readonly specializationId?: number;
  readonly technologyId?: number;
  readonly region: EmployeeCapabilityRegion;
  readonly maxSupportLevel: EmployeeCapabilityLevel;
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
  readonly technologyTitle?: string;
  readonly technologyCode?: string;
  /** Persisted fields retained for reading legacy capability records. */
  readonly capabilityRole?: EmployeeCapabilityRole;
  readonly projectId?: number;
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
  readonly technologies?: readonly IEmployeeCapabilityTechnologyReference[];
  readonly projects: readonly IEmployeeCapabilityProjectReference[];
}
