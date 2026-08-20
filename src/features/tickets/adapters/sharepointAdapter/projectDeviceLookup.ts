interface ILookupValue {
  Id?: unknown;
}

interface ILookupResults {
  results?: unknown;
}

const toPositiveId = (value: unknown): number | undefined => {
  const id = typeof value === "number" ? value : Number(value);
  return Number.isInteger(id) && id > 0 ? id : undefined;
};

const isLookupResults = (value: unknown): value is ILookupResults =>
  !!value && typeof value === "object" && "results" in value;

const toValues = (value: unknown): readonly unknown[] => {
  if (Array.isArray(value)) return value;
  if (isLookupResults(value) && Array.isArray(value.results)) return value.results;
  return value === undefined || value === null ? [] : [value];
};

/** Normalizes SharePoint LookupMulti values from REST and PnP response shapes. */
export const getProjectDeviceIds = (
  lookupValue: unknown,
  lookupIdValue?: unknown,
): readonly number[] => {
  const ids = [...toValues(lookupValue), ...toValues(lookupIdValue)]
    .map((value) => {
      if (value && typeof value === "object" && "Id" in value) {
        return toPositiveId((value as ILookupValue).Id);
      }
      return toPositiveId(value);
    })
    .filter((id): id is number => id !== undefined);
  return Array.from(new Set(ids));
};
