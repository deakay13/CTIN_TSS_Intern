export type SupportCatalogImportEntityType = "SupportProject" | "SlaPolicy" | "Asset";

export interface ITabularImportSource {
  sourceName: string;
  columns: readonly string[];
  rows: readonly (readonly unknown[])[];
}

export interface IImportColumnMapping {
  sourceColumn: string;
  targetField: string;
  required?: boolean;
}

export interface IImportForeignReference {
  field: string;
  referenceType: string;
  required?: boolean;
}

export interface IImportSchema {
  entityType: SupportCatalogImportEntityType;
  columns: readonly IImportColumnMapping[];
  businessKeyFields: readonly string[];
  foreignReferences: readonly IImportForeignReference[];
}

export interface IParsedImportRecord {
  sourceRow: number;
  businessKey: string;
  values: Readonly<Record<string, string>>;
}

export interface IParsedImport {
  sourceName: string;
  entityType: SupportCatalogImportEntityType;
  records: readonly IParsedImportRecord[];
  missingSourceColumns: readonly string[];
}
