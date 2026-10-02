import type { IReportDateRange } from "../domain/models/ReportQuery";

export type ReportQuickPresetKey = "thisMonth" | "lastMonth" | "thisQuarter" | "custom";

const UTC_PLUS_SEVEN_MS = 7 * 60 * 60 * 1000;
const TIME_ZONE: IReportDateRange["timeZone"] = "Asia/Ho_Chi_Minh";

export interface IReportDatePresetOption {
  readonly key: ReportQuickPresetKey;
  readonly label: string;
  getRange?(): IReportDateRange;
}

const getCurrentHcmDate = (): {
  readonly now: Date;
  readonly year: number;
  readonly month: number;
  readonly day: number;
} => {
  const now = new Date();
  const localNow = new Date(now.getTime() + UTC_PLUS_SEVEN_MS);
  return {
    now,
    year: localNow.getUTCFullYear(),
    month: localNow.getUTCMonth(),
    day: localNow.getUTCDate(),
  };
};

const hcmDayStart = (year: number, month: number, day = 1): Date =>
  new Date(Date.UTC(year, month, day) - UTC_PLUS_SEVEN_MS);

export const getQuickDatePresets = (): readonly IReportDatePresetOption[] => [
  {
    key: "thisMonth",
    label: "Tháng này",
    getRange: () => {
      const { now, year, month } = getCurrentHcmDate();
      return {
        fromInclusive: hcmDayStart(year, month).toISOString(),
        toExclusive: now.toISOString(),
        timeZone: TIME_ZONE,
      };
    },
  },
  {
    key: "lastMonth",
    label: "Tháng trước",
    getRange: () => {
      const { year, month } = getCurrentHcmDate();
      return {
        fromInclusive: hcmDayStart(year, month - 1).toISOString(),
        toExclusive: hcmDayStart(year, month).toISOString(),
        timeZone: TIME_ZONE,
      };
    },
  },
  {
    key: "thisQuarter",
    label: "Quý này",
    getRange: () => {
      const { now, year, month } = getCurrentHcmDate();
      const quarterStartMonth = Math.floor(month / 3) * 3;
      return {
        fromInclusive: hcmDayStart(year, quarterStartMonth).toISOString(),
        toExclusive: now.toISOString(),
        timeZone: TIME_ZONE,
      };
    },
  },
];

export const detectActivePreset = (dateRange: IReportDateRange, now = new Date()): ReportQuickPresetKey => {
  const fromInstant = Date.parse(dateRange.fromInclusive);
  const toInstant = Date.parse(dateRange.toExclusive);
  if (!Number.isFinite(fromInstant) || !Number.isFinite(toInstant)) return "custom";

  const localNow = new Date(now.getTime() + UTC_PLUS_SEVEN_MS);
  const year = localNow.getUTCFullYear();
  const month = localNow.getUTCMonth();
  const thisMonthStart = hcmDayStart(year, month).getTime();
  const lastMonthStart = hcmDayStart(year, month - 1).getTime();
  const quarterStartMonth = Math.floor(month / 3) * 3;
  const thisQuarterStart = hcmDayStart(year, quarterStartMonth).getTime();

  // A report remains in its preset after calculation, with a fixed cutoff today.
  const isTodayCutoff = toInstant > hcmDayStart(year, month, localNow.getUTCDate()).getTime() &&
    toInstant <= now.getTime();
  const isExactOrCloseToLastMonthEnd = Math.abs(toInstant - thisMonthStart) < 1000;

  if (Math.abs(fromInstant - thisMonthStart) < 1000 && isTodayCutoff) {
    return "thisMonth";
  }
  if (Math.abs(fromInstant - lastMonthStart) < 1000 && isExactOrCloseToLastMonthEnd) {
    return "lastMonth";
  }
  if (Math.abs(fromInstant - thisQuarterStart) < 1000 && isTodayCutoff) {
    return "thisQuarter";
  }

  return "custom";
};

export const getCustomPeriodLabel = (dateRange: IReportDateRange, now = new Date()): string => {
  const fromLocal = Date.parse(dateRange.fromInclusive) + UTC_PLUS_SEVEN_MS;
  const toLocal = Date.parse(dateRange.toExclusive) + UTC_PLUS_SEVEN_MS;
  const dayMs = 24 * 60 * 60 * 1000;
  return fromLocal % dayMs === 0 && toLocal % dayMs !== 0 &&
    Math.floor(toLocal / dayMs) === Math.floor((now.getTime() + UTC_PLUS_SEVEN_MS) / dayMs) &&
    Math.floor(toLocal / dayMs) - Math.floor(fromLocal / dayMs) === 29
    ? "30 ngày gần nhất"
    : "Khoảng ngày tùy chọn";
};
