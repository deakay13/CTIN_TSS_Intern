import { REPORT_UNAVAILABLE_DISPLAY } from "../ReportUnavailableDisplay";
import type {
  IReportSlaTimelineMetrics,
  IReportSlaTimelineEventMetric,
  IReportWorkloadRow,
  IReportCustomerProjectMetrics,
} from "../../../domain/models/ReportDetailModels";
import type { IReportDateRange } from "../../../domain/models/ReportQuery";

const HCM_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface IReportSlaTimelineGroupOption {
  readonly key: string;
  readonly severityKey: string;
  readonly slaDefinitionKey: string;
  readonly label: string;
  readonly rows: readonly IReportSlaTimelineMetrics[];
}

export type ReportChartSeries = { name: string; data: (number | null)[] }[];

export const formatReportChartDay = (day: string): string => {
  if (!day) return "";
  const parts = day.split("T")[0].split("-");
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return day;
};

export const buildReportChartDays = (dateRange: IReportDateRange): readonly string[] => {
  const from = Date.parse(dateRange.fromInclusive);
  const to = Date.parse(dateRange.toExclusive);
  if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to) return [];

  const localFrom = new Date(from + HCM_OFFSET_MS);
  let day = Date.UTC(localFrom.getUTCFullYear(), localFrom.getUTCMonth(), localFrom.getUTCDate());
  const localTo = to + HCM_OFFSET_MS;
  const days: string[] = [];
  while (day < localTo) {
    days.push(new Date(day).toISOString().slice(0, 10));
    day += DAY_MS;
  }
  return days;
};

export const buildSlaTimelineGroups = (
  rows: readonly IReportSlaTimelineMetrics[]
): readonly IReportSlaTimelineGroupOption[] => {
  const groups = new Map<string, IReportSlaTimelineMetrics[]>();
  const eligibleTotals = new Map<string, number>();

  rows.forEach((r) => {
    const key = `${r.severityKey}::${r.slaDefinitionKey}`;
    if (!groups.has(key)) {
      groups.set(key, []);
      eligibleTotals.set(key, 0);
    }
    groups.get(key)!.push(r);
    eligibleTotals.set(key, eligibleTotals.get(key)! + r.eligibleTicketSlaCount);
  });

  const options: Array<IReportSlaTimelineGroupOption & { _eligibleTotal: number }> = Array.from(groups.entries()).map(([key, groupRows]) => {
    const severityKey = groupRows[0].severityKey;
    const slaDefinitionKey = groupRows[0].slaDefinitionKey;

    const label = `${severityKey} · ${slaDefinitionKey.split("@")[0]}`;

    return {
      key,
      severityKey,
      slaDefinitionKey,
      label,
      rows: groupRows,
      _eligibleTotal: eligibleTotals.get(key)!,
    };
  });

  options.sort((a, b) => {
    if (b._eligibleTotal !== a._eligibleTotal) {
      return b._eligibleTotal - a._eligibleTotal;
    }
    const severityRank = (value: string): number => {
      if (value === "Critical" || value.includes("Critical")) return 0;
      if (value === "High" || value.includes("High")) return 1;
      if (value === "Medium" || value.includes("Medium")) return 2;
      if (value === "Low" || value.includes("Low")) return 3;
      return 4;
    };
    const rankDifference = severityRank(a.severityKey) - severityRank(b.severityKey);
    if (rankDifference !== 0) return rankDifference;
    return a.label.localeCompare(b.label, "vi");
  });

  return options.map(({ _eligibleTotal, ...rest }) => rest);
};

export const buildSlaTimelineSeries = (
  rows: readonly IReportSlaTimelineMetrics[],
  days: readonly string[] = [...rows].sort((left, right) => left.bucketStartUtc.localeCompare(right.bucketStartUtc)).map((row) => row.day),
): ReportChartSeries => {
  const rowsByDay = new Map(rows.map((row) => [row.day, row]));

  const mapMetric = (m: IReportSlaTimelineEventMetric): number | null => {
    if (m.availability === "unavailable" || m.rate === null) return null;
    return Number((m.rate * 100).toFixed(1));
  };

  return [
    { name: "Cảnh báo", data: days.map((day) => rowsByDay.has(day) ? mapMetric(rowsByDay.get(day)!.warning) : null) },
    { name: "Vi phạm", data: days.map((day) => rowsByDay.has(day) ? mapMetric(rowsByDay.get(day)!.breach) : null) },
    { name: "Tạm dừng", data: days.map((day) => rowsByDay.has(day) ? mapMetric(rowsByDay.get(day)!.pause) : null) },
    { name: "Tiếp tục", data: days.map((day) => rowsByDay.has(day) ? mapMetric(rowsByDay.get(day)!.resume) : null) },
    { name: "Chuyển cấp", data: days.map((day) => rowsByDay.has(day) ? mapMetric(rowsByDay.get(day)!.escalation) : null) },
  ];
};

export type ReportWorkloadChartMetric =
  | "assigned"
  | "inProgress"
  | "waiting"
  | "overdue"
  | "closed"
  | "worklogDuration";

export interface IReportRankingPoint {
  readonly key: string;
  readonly fullLabel: string;
  readonly displayLabel: string;
  readonly value: number;
}

export interface IReportRankingResult {
  readonly points: readonly IReportRankingPoint[];
  readonly unavailableCount: number;
  readonly hiddenCount: number;
}

export const buildWorkloadRanking = (
  rows: readonly IReportWorkloadRow[],
  groupKind: IReportWorkloadRow["groupKind"],
  metric: ReportWorkloadChartMetric,
  limit: number
): IReportRankingResult => {
  const filteredRows = rows.filter((r) => r.groupKind === groupKind);

  let unavailableCount = 0;
  const validPoints: IReportRankingPoint[] = [];

  for (const row of filteredRows) {
    let value: number | null = null;
    let isUnavailable = false;

    if (metric === "overdue") {
      if (row.overdue.kind === "unavailable") {
        isUnavailable = true;
      } else {
        value = row.overdue.value;
      }
    } else if (metric === "worklogDuration") {
      if (row.worklogDuration.kind === "unavailable") {
        isUnavailable = true;
      } else {
        value = row.worklogDuration.value;
      }
    } else {
      value = row[metric];
    }

    if (isUnavailable || value === null) {
      unavailableCount++;
    } else {
      validPoints.push({
        key: row.groupKey,
        fullLabel: row.groupLabel || REPORT_UNAVAILABLE_DISPLAY,
        displayLabel: row.groupLabel || REPORT_UNAVAILABLE_DISPLAY,
        value: value,
      });
    }
  }

  validPoints.sort((a, b) => {
    if (b.value !== a.value) return b.value - a.value;
    return a.fullLabel.localeCompare(b.fullLabel, "vi");
  });

  const hiddenCount = Math.max(0, validPoints.length - limit);
  const points = validPoints.slice(0, limit);

  return {
    points,
    unavailableCount,
    hiddenCount,
  };
};

export const getCustomerProjectLabel = (row: IReportCustomerProjectMetrics): string => {
  if (row.grain === "Customer") {
    return `Khách hàng: ${row.customerCode || REPORT_UNAVAILABLE_DISPLAY}`;
  } else if (row.grain === "Project") {
    return `Dự án: ${row.projectCode || REPORT_UNAVAILABLE_DISPLAY}`;
  } else {
    return `${row.customerCode || REPORT_UNAVAILABLE_DISPLAY} / ${row.projectCode || REPORT_UNAVAILABLE_DISPLAY}`;
  }
};

export type ReportCustomerProjectDimension = "customer" | "project";

export const buildCustomerProjectBreachRanking = (
  rows: readonly IReportCustomerProjectMetrics[],
  dimension: ReportCustomerProjectDimension,
  limit: number,
): readonly { readonly label: string; readonly breachedCount: number }[] => {
  const grouped = new Map<string, number>();

  rows.forEach((row) => {
    const value = dimension === "customer" ? row.customerCode : row.projectCode;
    const label = dimension === "customer"
      ? `Khách hàng: ${value || REPORT_UNAVAILABLE_DISPLAY}`
      : `Dự án: ${value || REPORT_UNAVAILABLE_DISPLAY}`;
    grouped.set(label, (grouped.get(label) || 0) + row.slaBreachedCount);
  });

  return Array.from(grouped.entries())
    .map(([label, breachedCount]) => ({ label, breachedCount }))
    .sort((left, right) => right.breachedCount - left.breachedCount || left.label.localeCompare(right.label, "vi"))
    .slice(0, limit);
};

export const buildCustomerProjectVolumeRanking = (
  rows: readonly IReportCustomerProjectMetrics[],
  limit: number
): IReportRankingResult => {
  const points: IReportRankingPoint[] = rows.map((row, index) => {
    const label = getCustomerProjectLabel(row);
    const key = `${row.grain}_${row.customerCode || "none"}_${row.projectCode || "none"}_${index}`;
    return {
      key,
      fullLabel: label,
      displayLabel: label,
      value: row.ticketVolume,
    };
  });

  points.sort((a, b) => {
    if (b.value !== a.value) return b.value - a.value;
    return a.fullLabel.localeCompare(b.fullLabel, "vi");
  });

  const hiddenCount = Math.max(0, points.length - limit);
  return {
    points: points.slice(0, limit),
    unavailableCount: 0,
    hiddenCount,
  };
};

export interface IReportCustomerSlaCompositionPoint {
  readonly key: string;
  readonly fullLabel: string;
  readonly displayLabel: string;
  readonly met: number;
  readonly breached: number;
  readonly notConfigured: number;
  readonly other: number;
}

export interface IReportCustomerSlaCompositionResult {
  readonly rows: readonly IReportCustomerSlaCompositionPoint[];
  readonly invalidRowCount: number;
  readonly hiddenCount: number;
}

export const buildCustomerProjectSlaComposition = (
  rows: readonly IReportCustomerProjectMetrics[],
  limit: number
): IReportCustomerSlaCompositionResult => {
  const validPoints: IReportCustomerSlaCompositionPoint[] = [];
  let invalidRowCount = 0;

  const sortedInputRows = [...rows].sort((a, b) => {
    if (b.ticketVolume !== a.ticketVolume) return b.ticketVolume - a.ticketVolume;
    const labelA = getCustomerProjectLabel(a);
    const labelB = getCustomerProjectLabel(b);
    return labelA.localeCompare(labelB, "vi");
  });

  for (let i = 0; i < sortedInputRows.length; i++) {
    const row = sortedInputRows[i];
    const met = row.slaMetCount;
    const breached = row.slaBreachedCount;
    const notConfigured = row.slaNotConfiguredCount;
    const vol = row.ticketVolume;

    const isValidCounts =
      Number.isInteger(met) &&
      met >= 0 &&
      Number.isInteger(breached) &&
      breached >= 0 &&
      Number.isInteger(notConfigured) &&
      notConfigured >= 0 &&
      Number.isInteger(vol) &&
      vol >= 0;

    const sum = met + breached + notConfigured;
    const other = vol - sum;

    if (isValidCounts && other >= 0) {
      const label = getCustomerProjectLabel(row);
      const key = `${row.grain}_${row.customerCode || "none"}_${row.projectCode || "none"}_${i}`;
      validPoints.push({
        key,
        fullLabel: label,
        displayLabel: label,
        met,
        breached,
        notConfigured,
        other,
      });
    } else {
      invalidRowCount++;
    }
  }

  const hiddenCount = Math.max(0, validPoints.length - limit);
  return {
    rows: validPoints.slice(0, limit),
    invalidRowCount,
    hiddenCount,
  };
};
