import { getWeekRange, getWeeksInYear } from "@features/reports";
import type { IHomeWeekRange } from "../models/IHomeDashboard";

export const MONTH_OPTIONS = [
  { value: 1, label: "Tháng 1" },
  { value: 2, label: "Tháng 2" },
  { value: 3, label: "Tháng 3" },
  { value: 4, label: "Tháng 4" },
  { value: 5, label: "Tháng 5" },
  { value: 6, label: "Tháng 6" },
  { value: 7, label: "Tháng 7" },
  { value: 8, label: "Tháng 8" },
  { value: 9, label: "Tháng 9" },
  { value: 10, label: "Tháng 10" },
  { value: 11, label: "Tháng 11" },
  { value: 12, label: "Tháng 12" },
];

export const QUARTER_OPTIONS = [
  { value: 1, label: "Quý 1", startMonth: 1, endMonth: 3 },
  { value: 2, label: "Quý 2", startMonth: 4, endMonth: 6 },
  { value: 3, label: "Quý 3", startMonth: 7, endMonth: 9 },
  { value: 4, label: "Quý 4", startMonth: 10, endMonth: 12 },
] as const;

function dateOnly(value: Date): Date {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

function rangesOverlap(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return dateOnly(aStart).getTime() <= dateOnly(bEnd).getTime() &&
    dateOnly(aEnd).getTime() >= dateOnly(bStart).getTime();
}

export function getMonthWeekRange(year: number, month: number): IHomeWeekRange {
  return getMonthSpanWeekRange(year, month, 1, "month");
}

export function getMonthSpanWeekRange(
  year: number,
  startMonth: number,
  monthCount: number,
  periodType: IHomeWeekRange["periodType"] = "month",
): IHomeWeekRange {
  const normalizedStartMonth = Math.min(Math.max(startMonth, 1), 12);
  const normalizedEndMonth = Math.min(normalizedStartMonth + Math.max(monthCount, 1) - 1, 12);
  const monthStart = new Date(year, normalizedStartMonth - 1, 1);
  const monthEnd = new Date(year, normalizedEndMonth, 0);
  const weeks = getWeeksInYear(year, false)
    .map((week) => week.value)
    .filter((week) => {
      const range = getWeekRange(week, year);
      return rangesOverlap(range.start, range.end, monthStart, monthEnd);
    });

  const fallbackWeek = weeks[0] || 1;
  return {
    year,
    periodType,
    month: normalizedStartMonth,
    startMonth: normalizedStartMonth,
    endMonth: normalizedEndMonth,
    startWeek: weeks[0] || fallbackWeek,
    endWeek: weeks[weeks.length - 1] || fallbackWeek,
    weeks: weeks.length > 0 ? weeks : [fallbackWeek],
  };
}

export function getMonthRangeWeekRange(
  year: number,
  startMonth: number,
  endMonth: number,
): IHomeWeekRange {
  const normalizedStartMonth = Math.min(Math.max(startMonth, 1), 12);
  const normalizedEndMonth = Math.min(Math.max(endMonth, normalizedStartMonth), 12);
  return getMonthSpanWeekRange(
    year,
    normalizedStartMonth,
    normalizedEndMonth - normalizedStartMonth + 1,
    "range",
  );
}

export function getQuarterWeekRange(year: number, quarter: 1 | 2 | 3 | 4): IHomeWeekRange {
  const option = QUARTER_OPTIONS.find((item) => item.value === quarter) || QUARTER_OPTIONS[0];
  return {
    ...getMonthSpanWeekRange(year, option.startMonth, 3, "quarter"),
    quarter,
  };
}

export function getYearWeekRange(year: number): IHomeWeekRange {
  const weeks = getWeeksInYear(year, false).map((week) => week.value);
  const fallbackWeek = weeks[0] || 1;
  return {
    year,
    periodType: "year",
    startMonth: 1,
    endMonth: 12,
    startWeek: weeks[0] || fallbackWeek,
    endWeek: weeks[weeks.length - 1] || fallbackWeek,
    weeks: weeks.length > 0 ? weeks : [fallbackWeek],
  };
}

export function getWeekSpanRange(year: number, week: number): IHomeWeekRange {
  return {
    year,
    periodType: "week",
    startWeek: week,
    endWeek: week,
    weeks: [week],
  };
}

export function getMonthPeriodLabel(period: Pick<IHomeWeekRange, "year" | "month" | "startWeek" | "endWeek">): string {
  const typedPeriod = period as IHomeWeekRange;
  if (typedPeriod.periodType === "year") {
    return `Năm ${period.year}`;
  }

  if (typedPeriod.periodType === "quarter" && typedPeriod.quarter) {
    return `Quý ${typedPeriod.quarter}/${period.year}`;
  }

  if (typedPeriod.startMonth && typedPeriod.endMonth && typedPeriod.startMonth !== typedPeriod.endMonth) {
    return `Tháng ${typedPeriod.startMonth} - ${typedPeriod.endMonth}/${period.year}`;
  }

  if (!period.month) {
    return period.startWeek === period.endWeek
      ? `Tuần ${period.startWeek}/${period.year}`
      : `Tuần ${period.startWeek} - ${period.endWeek}/${period.year}`;
  }

  return `Tháng ${period.month}/${period.year}`;
}

export function getPreviousPeriod(period: IHomeWeekRange): IHomeWeekRange {
  const { year, periodType, month, quarter } = period;
  if (periodType === "quarter" && quarter) {
    const prevQuarter = quarter === 1 ? 4 : (quarter - 1) as 1 | 2 | 3 | 4;
    const prevYear = quarter === 1 ? year - 1 : year;
    return getQuarterWeekRange(prevYear, prevQuarter);
  }
  if (periodType === "year") {
    return getYearWeekRange(year - 1);
  }
  if (periodType === "month" && month) {
    const prevMonth = month === 1 ? 12 : month - 1;
    const prevYear = month === 1 ? year - 1 : year;
    return getMonthWeekRange(prevYear, prevMonth);
  }
  if (periodType === "week") {
    const prevWeek = period.startWeek === 1 ? 52 : period.startWeek - 1;
    const prevYear = period.startWeek === 1 ? year - 1 : year;
    return getWeekSpanRange(prevYear, prevWeek);
  }

  const weekCount = period.weeks.length;
  const prevEndWeek = period.startWeek - 1;
  const prevStartWeek = Math.max(1, prevEndWeek - weekCount + 1);
  const weeks = [];
  for (let w = prevStartWeek; w <= prevEndWeek; w++) {
    weeks.push(w);
  }
  return {
    year: prevEndWeek < 1 ? year - 1 : year,
    periodType: "range",
    startWeek: prevStartWeek,
    endWeek: prevEndWeek,
    weeks: weeks.length > 0 ? weeks : [1],
  };
}
