const MINIMUM_SYNCHRONOUS_ROW_LIMIT = 1;
const MAXIMUM_SYNCHRONOUS_ROW_LIMIT = 4999;

/**
 * Invalid deployment configuration disables export only. Dashboard reads remain
 * available because no default limit is silently invented here.
 */
export const parseReportExportSynchronousRowLimit = (value: unknown): number | undefined => {
  if (typeof value !== "string" || !/^\d+$/.test(value.trim())) return undefined;
  const parsed = Number(value.trim());
  return Number.isInteger(parsed) &&
    parsed >= MINIMUM_SYNCHRONOUS_ROW_LIMIT &&
    parsed <= MAXIMUM_SYNCHRONOUS_ROW_LIMIT
    ? parsed
    : undefined;
};

export default parseReportExportSynchronousRowLimit;
