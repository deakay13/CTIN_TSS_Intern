import UserPreferenceRepository from "./UserPreferenceRepository";
import {
  TABLE_PREFERENCE_SCHEMA_VERSION,
  type ITablePreferenceSettings,
  type IUserTablePreferenceRecord,
} from "./models";

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function uniqueKnownIds(value: unknown, knownIds: Set<string>): string[] {
  if (!Array.isArray(value)) return [];

  const seen = new Set<string>();
  const result: string[] = [];
  value.forEach((item) => {
    if (typeof item !== "string" || !knownIds.has(item) || seen.has(item)) return;
    seen.add(item);
    result.push(item);
  });
  return result;
}

export function normalizeUserEmail(email: string): string {
  return (email || "").trim().toLowerCase();
}

export function buildTablePreferenceKey(email: string, screenKey: string): string {
  return `${normalizeUserEmail(email)}|${screenKey.trim().toLowerCase()}`;
}

export function createDefaultTablePreferenceSettings(
  defaultColumnOrder: string[],
): ITablePreferenceSettings {
  return {
    columnOrder: [...defaultColumnOrder],
    hiddenColumnIds: [],
    columnWidths: {},
    pinnedColumns: { left: [], right: [] },
  };
}

export function normalizeColumnOrder(
  savedOrder: unknown,
  defaultColumnOrder: string[],
): string[] {
  const knownIds = new Set(defaultColumnOrder);
  const savedKnownIds = uniqueKnownIds(savedOrder, knownIds);
  const savedSet = new Set(savedKnownIds);
  return [
    ...savedKnownIds,
    ...defaultColumnOrder.filter((columnId) => !savedSet.has(columnId)),
  ];
}

export function normalizeHiddenColumnIds(
  savedHiddenColumnIds: unknown,
  defaultColumnOrder: string[],
): string[] {
  const hiddenColumnIds = uniqueKnownIds(
    savedHiddenColumnIds,
    new Set(defaultColumnOrder),
  );

  // A table with no visible columns is not usable. Keep the first default
  // column visible if persisted data comes from an invalid or older client.
  if (
    defaultColumnOrder.length > 0 &&
    hiddenColumnIds.length >= defaultColumnOrder.length
  ) {
    return hiddenColumnIds.filter(
      (columnId) => columnId !== defaultColumnOrder[0],
    );
  }

  return hiddenColumnIds;
}

export function parseTablePreferenceSettings(
  rawJson: string | undefined,
  defaultColumnOrder: string[],
): ITablePreferenceSettings {
  const defaults = createDefaultTablePreferenceSettings(defaultColumnOrder);
  if (!rawJson) return defaults;

  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!isObject(parsed)) return defaults;

    const knownIds = new Set(defaultColumnOrder);
    const pinned = isObject(parsed.pinnedColumns) ? parsed.pinnedColumns : {};
    const rawWidths = isObject(parsed.columnWidths) ? parsed.columnWidths : {};
    const columnWidths: Record<string, number> = {};

    Object.keys(rawWidths).forEach((columnId) => {
      const width = rawWidths[columnId];
      if (
        knownIds.has(columnId) &&
        typeof width === "number" &&
        Number.isFinite(width) &&
        width > 0
      ) {
        columnWidths[columnId] = width;
      }
    });

    return {
      columnOrder: normalizeColumnOrder(parsed.columnOrder, defaultColumnOrder),
      hiddenColumnIds: normalizeHiddenColumnIds(
        parsed.hiddenColumnIds,
        defaultColumnOrder,
      ),
      columnWidths,
      pinnedColumns: {
        left: uniqueKnownIds(pinned.left, knownIds),
        right: uniqueKnownIds(pinned.right, knownIds),
      },
    };
  } catch {
    return defaults;
  }
}

export default class TablePreferenceService {
  public constructor(private readonly repository: UserPreferenceRepository) {}

  public async load(
    userEmail: string,
    screenKey: string,
    defaultColumnOrder: string[],
    signal?: AbortSignal,
  ): Promise<{
    record: IUserTablePreferenceRecord | null;
    settings: ITablePreferenceSettings;
  }> {
    const normalizedEmail = normalizeUserEmail(userEmail);
    const preferenceKey = buildTablePreferenceKey(normalizedEmail, screenKey);
    const record = await this.repository.getByKey(preferenceKey, signal);

    return {
      record,
      settings: parseTablePreferenceSettings(
        record?.settingsJson,
        defaultColumnOrder,
      ),
    };
  }

  public async save(
    recordId: number | undefined,
    userEmail: string,
    screenKey: string,
    settings: ITablePreferenceSettings,
  ): Promise<IUserTablePreferenceRecord> {
    const normalizedEmail = normalizeUserEmail(userEmail);
    const normalizedScreenKey = screenKey.trim().toLowerCase();
    return this.repository.upsert({
      id: recordId,
      preferenceKey: buildTablePreferenceKey(normalizedEmail, normalizedScreenKey),
      userEmail: normalizedEmail,
      screenKey: normalizedScreenKey,
      settingsJson: JSON.stringify(settings),
      schemaVersion: TABLE_PREFERENCE_SCHEMA_VERSION,
    });
  }
}
