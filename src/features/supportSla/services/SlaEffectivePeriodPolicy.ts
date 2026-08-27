const ISO_INSTANT_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;

const LEGACY_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

interface ISlaDateTimeParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const padDateTimePart = (value: number): string => String(value).padStart(2, "0");

const dateTimePartsInTimeZone = (date: Date, timeZone: string): ISlaDateTimeParts => {
  const values: { [key: string]: string } = {};
  new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(date).forEach((part) => {
    values[part.type] = part.value;
  });
  const hour = Number(values.hour);
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: hour === 24 ? 0 : hour,
    minute: Number(values.minute),
    second: Number(values.second),
  };
};

const timeZoneOffsetMilliseconds = (date: Date, timeZone: string): number => {
  const parts = dateTimePartsInTimeZone(date, timeZone);
  return Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  ) - date.getTime();
};

const parseDateTimeLocalInput = (value: string): ISlaDateTimeParts | undefined => {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return undefined;
  const parts: ISlaDateTimeParts = {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: Number(match[4]),
    minute: Number(match[5]),
    second: 0,
  };
  const normalized = new Date(Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
  ));
  return normalized.getUTCFullYear() === parts.year &&
    normalized.getUTCMonth() === parts.month - 1 &&
    normalized.getUTCDate() === parts.day &&
    normalized.getUTCHours() === parts.hour &&
    normalized.getUTCMinutes() === parts.minute
    ? parts
    : undefined;
};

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

export const toDateTimeLocalInput = (value?: string, timeZone?: string): string => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  if (timeZone) {
    const parts = dateTimePartsInTimeZone(date, timeZone);
    return `${parts.year}-${padDateTimePart(parts.month)}-${padDateTimePart(parts.day)}T${padDateTimePart(parts.hour)}:${padDateTimePart(parts.minute)}`;
  }
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
};

export const fromDateTimeLocalInput = (value: string, timeZone?: string): string => {
  if (!value) return "";
  if (timeZone) {
    const parts = parseDateTimeLocalInput(value);
    if (!parts) return "";
    const wallClockUtc = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
    );
    let candidate = wallClockUtc;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const next = wallClockUtc - timeZoneOffsetMilliseconds(new Date(candidate), timeZone);
      if (next === candidate) break;
      candidate = next;
    }
    const zonedDate = new Date(candidate);
    return Number.isNaN(zonedDate.getTime()) ? "" : zonedDate.toISOString();
  }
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
