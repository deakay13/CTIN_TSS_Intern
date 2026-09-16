export type CustomerImportField =
  | "name"
  | "phone"
  | "email"
  | "region"
  | "serviceGroup";

export interface ICustomerImportValues {
  readonly code: string;
  readonly name: string;
  readonly phone: string;
  readonly email: string;
  readonly region: string;
  readonly serviceGroup: string;
}

export interface IParsedCustomerImportRow extends ICustomerImportValues {
  readonly sourceRow: number;
}

export interface ICustomerImportExisting extends ICustomerImportValues {
  readonly id: number;
  readonly isActive: boolean;
}

export interface ICustomerImportChange {
  readonly field: CustomerImportField;
  readonly label: string;
  readonly oldValue: string;
  readonly newValue: string;
}

export type CustomerImportPreviewStatus = "create" | "update" | "unchanged" | "error";

export interface ICustomerImportPreviewRow {
  readonly sourceRow: number;
  readonly status: CustomerImportPreviewStatus;
  readonly values: ICustomerImportValues;
  readonly existingId?: number;
  readonly changes: readonly ICustomerImportChange[];
  readonly errors: readonly string[];
}

export interface ICustomerImportPreview {
  readonly rows: readonly ICustomerImportPreviewRow[];
  readonly createCount: number;
  readonly updateCount: number;
  readonly unchangedCount: number;
  readonly errorCount: number;
}

export type CustomerImportResultStatus = "created" | "updated" | "unchanged" | "skipped" | "failed";

export interface ICustomerImportResultRow {
  readonly sourceRow: number;
  readonly code: string;
  readonly status: CustomerImportResultStatus;
  readonly message: string;
}

export interface ICustomerImportResult {
  readonly rows: readonly ICustomerImportResultRow[];
  readonly successCount: number;
  readonly failedCount: number;
  readonly skippedCount: number;
}

export interface ICustomerImportRepository {
  listCustomers(): Promise<readonly ICustomerImportExisting[]>;
  getRegionChoices(): Promise<readonly string[]>;
  getServiceGroupChoices(): Promise<readonly string[]>;
  createCustomer(values: ICustomerImportValues): Promise<void>;
  updateCustomer(id: number, changes: readonly ICustomerImportChange[]): Promise<void>;
}

export interface ICustomerImportService {
  preview(file: File): Promise<ICustomerImportPreview>;
  execute(
    preview: ICustomerImportPreview,
    onProgress?: (completed: number, total: number) => void,
  ): Promise<ICustomerImportResult>;
  buildTemplateCsv(): string;
  buildResultCsv(result: ICustomerImportResult): string;
  buildTemplateXlsx?(): Promise<ArrayBuffer>;
}
