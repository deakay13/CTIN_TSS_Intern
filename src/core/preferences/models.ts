export const TABLE_PREFERENCE_SCHEMA_VERSION = 1;

export interface ITablePreferencePinnedColumns {
  left: string[];
  right: string[];
}

export interface ITablePreferenceSettings {
  columnOrder: string[];
  hiddenColumnIds: string[];
  columnWidths: Record<string, number>;
  pinnedColumns: ITablePreferencePinnedColumns;
}

export interface IUserTablePreferenceRecord {
  id?: number;
  preferenceKey: string;
  userEmail: string;
  screenKey: string;
  settingsJson: string;
  schemaVersion: number;
  modifiedAt?: string;
}

export interface IColumnPreferenceOption {
  id: string;
  label: string;
}

