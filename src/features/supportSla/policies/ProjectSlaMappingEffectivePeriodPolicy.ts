import type { ISlaProjectOption } from "../models/ISlaProjectCatalog";
import type { ISlaProjectSlaMapping } from "../models/ISlaMapping";

export const PROJECT_OPEN_ENDED_DATE_KEY = "9999-12-31";

export const PROJECT_SLA_PERIOD_NO_OVERLAP_MESSAGE =
  "Liên kết nằm ngoài thời hạn phục vụ của dự án.";

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const dateKey = (value?: string): string | undefined => {
  const normalized = value?.trim();

  if (!normalized || !DATE_KEY_PATTERN.test(normalized)) {
    return undefined;
  }

  return normalized;
};

const finiteEndDateKey = (value?: string): string | undefined => {
  const normalized = dateKey(value);
  return normalized === PROJECT_OPEN_ENDED_DATE_KEY ? undefined : normalized;
};

/** Expired projects remain linkable for historical SLA configuration. */
export const isProjectSlaProjectExpired = (
  project?: Pick<ISlaProjectOption, "serviceEndDate">,
  asOf: Date = new Date(),
): boolean => {
  const serviceEndDate = finiteEndDateKey(project?.serviceEndDate);
  return Boolean(
    serviceEndDate &&
    !Number.isNaN(asOf.getTime()) &&
    serviceEndDate < asOf.toISOString().slice(0, 10),
  );
};

const latestDateKey = (values: readonly (string | undefined)[]): string | undefined => {
  const validValues = values
    .map(dateKey)
    .filter((value): value is string => Boolean(value));

  return validValues.sort().reverse()[0];
};

const earliestDateKey = (values: readonly (string | undefined)[]): string | undefined => {
  const validValues = values
    .map(finiteEndDateKey)
    .filter((value): value is string => Boolean(value));

  return validValues.sort()[0];
};

/** Returns the operational start date after applying both contract boundaries. */
export const getProjectSlaEffectiveStartDate = (
  mapping: Pick<ISlaProjectSlaMapping, "effectiveFrom">,
  project?: Pick<ISlaProjectOption, "serviceStartDate">,
): string | undefined =>
  latestDateKey([mapping.effectiveFrom, project?.serviceStartDate]);

/**
 * Returns the operational end date without mutating the persisted mapping.
 * An open-ended mapping is still capped by the project's service end date.
 */
export const getProjectSlaEffectiveEndDate = (
  mapping: Pick<ISlaProjectSlaMapping, "effectiveTo">,
  project?: Pick<ISlaProjectOption, "serviceEndDate">,
): string | undefined =>
  earliestDateKey([mapping.effectiveTo, project?.serviceEndDate]);

/** Returns a validation issue when the link and project periods have no date in common. */
export const getProjectSlaEffectivePeriodIssue = (
  mapping: Pick<ISlaProjectSlaMapping, "effectiveFrom" | "effectiveTo">,
  project?: Pick<ISlaProjectOption, "serviceStartDate" | "serviceEndDate">,
): string | undefined => {
  const effectiveFrom = getProjectSlaEffectiveStartDate(mapping, project);
  const effectiveTo = getProjectSlaEffectiveEndDate(mapping, project);
  return effectiveFrom && effectiveTo && effectiveFrom > effectiveTo
    ? PROJECT_SLA_PERIOD_NO_OVERLAP_MESSAGE
    : undefined;
};
