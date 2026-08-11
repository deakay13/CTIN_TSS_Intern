const ISO_INSTANT_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;

const LEGACY_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const normalizeSlaInstant = (
  value: string,
  fieldLabel: string,
): string => {
  const normalized = value.trim();
  if (!ISO_INSTANT_PATTERN.test(normalized)) {
    throw new Error(`${fieldLabel} phải là thời gian ISO 8601 có timezone.`);
  }
  const instant = new Date(normalized);
  if (Number.isNaN(instant.getTime())) {
    throw new Error(`${fieldLabel} không hợp lệ.`);
  }
  return instant.toISOString();
};

/**
 * Normalizes persisted values while allowing date-only legacy records during
 * the migration window. New writes must use normalizeSlaInstant instead.
 */
export const normalizePersistedSlaInstant = (
  value: unknown,
  fieldLabel: string,
): string => {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${fieldLabel} là bắt buộc.`);
  }
  const normalized = value.trim();
  if (LEGACY_DATE_PATTERN.test(normalized)) {
    return `${normalized}T00:00:00.000Z`;
  }
  return normalizeSlaInstant(normalized, fieldLabel);
};

export const validateSlaEffectivePeriod = (
  effectiveFrom: string,
  effectiveTo?: string,
): { effectiveFrom: string; effectiveTo?: string } => {
  const from = normalizeSlaInstant(effectiveFrom, "Thời gian bắt đầu hiệu lực");
  const to = effectiveTo
    ? normalizeSlaInstant(effectiveTo, "Thời gian kết thúc hiệu lực")
    : undefined;
  if (to && to <= from) {
    throw new Error("Thời gian kết thúc hiệu lực phải sau thời gian bắt đầu.");
  }
  return { effectiveFrom: from, effectiveTo: to };
};

export const isSlaEffectiveAt = (
  effectiveFrom: string,
  effectiveTo: string | undefined,
  asOf: Date,
): boolean => {
  const instant = asOf.getTime();
  if (Number.isNaN(instant)) {
    throw new Error("Thời điểm kiểm tra hiệu lực không hợp lệ.");
  }
  return parseSlaInstant(effectiveFrom, "EffectiveFrom") <= instant &&
    (!effectiveTo || instant < parseSlaInstant(effectiveTo, "EffectiveTo"));
};

/** Half-open interval overlap: [from, to). */
export const doSlaEffectivePeriodsOverlap = (
  leftFrom: string,
  leftTo: string | undefined,
  rightFrom: string,
  rightTo: string | undefined,
): boolean => {
  const leftFromInstant = parseSlaInstant(leftFrom, "EffectiveFrom");
  const rightFromInstant = parseSlaInstant(rightFrom, "EffectiveFrom");
  const leftToInstant = leftTo
    ? parseSlaInstant(leftTo, "EffectiveTo")
    : Number.POSITIVE_INFINITY;
  const rightToInstant = rightTo
    ? parseSlaInstant(rightTo, "EffectiveTo")
    : Number.POSITIVE_INFINITY;
  return rightFromInstant < leftToInstant &&
    leftFromInstant < rightToInstant;
};

export const toDateTimeLocalInput = (value?: string): string => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
};

export const fromDateTimeLocalInput = (value: string): string => {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
};

export const formatSlaInstant = (value?: string): string => {
  if (!value) return "Không giới hạn";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
};

export const getSlaDisplayTimeZone = (): string =>
  Intl.DateTimeFormat().resolvedOptions().timeZone || "Local";

const parseSlaInstant = (value: string, fieldLabel: string): number => {
  const instant = Date.parse(value);
  if (Number.isNaN(instant)) {
    throw new Error(`${fieldLabel} không hợp lệ.`);
  }
  return instant;
};
