export interface IEmployeeNameSource {
  readonly Title?: unknown;
  readonly FullName?: unknown;
  readonly Account?: { readonly Title?: unknown } | null;
}

const text = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() ? value.trim() : undefined;

const VIETNAMESE_DIACRITIC = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

const preferredText = (values: readonly unknown[], fallback: string): string => {
  const names = values.map(text).filter((value): value is string => Boolean(value));
  return names.find((value) => VIETNAMESE_DIACRITIC.test(value)) || names[0] || fallback.trim();
};

/** Uses the synchronized TSS employee name before SharePoint profile fallbacks. */
export const getEmployeeDisplayName = (
  employee: IEmployeeNameSource | null | undefined,
  fallback = "",
): string =>
  preferredText([employee?.FullName, employee?.Title, employee?.Account?.Title], fallback);

/** LST_Employees stores the accented Vietnamese name in Title. */
export const getHrmEmployeeDisplayName = (
  employee: IEmployeeNameSource | null | undefined,
  fallback = "",
): string =>
  preferredText([employee?.Title, employee?.FullName, employee?.Account?.Title], fallback);
