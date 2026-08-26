import {
  BUSINESS_CALENDAR_STATUSES,
  type IBusinessCalendar,
} from "../models/IBusinessCalendar";
import type { ISlaProjectSlaMapping, ISlaResolutionResult } from "../models/ISlaMapping";
import type { ISlaPolicyAdministrationRecord } from "../models/ISlaPolicyAdministration";
import type { TicketSeverity } from "@features/supportCore";
import {
  doSlaEffectivePeriodsOverlap,
  isSlaEffectiveAt,
} from "./SlaEffectivePeriodPolicy";
import {
  businessCalendarDateRangesOverlap,
  businessCalendarRangeEndDate,
  validateBusinessCalendarDateRange,
} from "../policies/BusinessCalendarDateRangePolicy";
import type { IBusinessCalendarHoliday } from "../models/IBusinessCalendar";

const validateCalendarExceptionRanges = (
  days: readonly IBusinessCalendarHoliday[],
  missingDateMessage: string,
  overlapMessage: string,
): void => {
  days.forEach((day, index) => {
    if (!day.date.trim()) throw new Error(missingDateMessage);
    const endDate = businessCalendarRangeEndDate(day.date, day.endDate);
    const dateRangeError = validateBusinessCalendarDateRange(day.date, endDate);
    if (dateRangeError === "invalid") throw new Error("Calendar exception date is invalid.");
    if (dateRangeError === "reversed") throw new Error("Calendar exception end date must not be before its start date.");
    if (days.slice(0, index).some((previous) => businessCalendarDateRangesOverlap(
      previous.date,
      previous.endDate,
      day.date,
      day.endDate,
    ))) {
      throw new Error(overlapMessage);
    }
  });
};

export default class SlaResolverService {
  public validateCalendar(calendar: IBusinessCalendar): void {
    if (!calendar.code.trim() || !calendar.name.trim() || !calendar.timeZone.trim()) throw new Error("Calendar code, name and timezone are required.");
    if (calendar.status && !BUSINESS_CALENDAR_STATUSES.includes(calendar.status)) {
      throw new Error("Calendar status must be Draft, Published or Archived.");
    }
    if (calendar.status === "Published" && calendar.workingPeriods.length === 0) {
      throw new Error("A Published business calendar must have at least one working period.");
    }
    const holidays = calendar.holidays;
    const specialWorkdays = calendar.specialWorkdays || [];
    validateCalendarExceptionRanges(
      holidays,
      "Calendar holiday date is required.",
      "Calendar holiday ranges cannot overlap.",
    );
    validateCalendarExceptionRanges(
      specialWorkdays,
      "Calendar special-workday date is required.",
      "Calendar special-workday ranges cannot overlap.",
    );
    if (specialWorkdays.some((day) => holidays.some((holiday) => businessCalendarDateRangesOverlap(
      holiday.date,
      holiday.endDate,
      day.date,
      day.endDate,
    )))) {
      throw new Error("Calendar holiday and special-workday ranges cannot overlap.");
    }
    const periods = calendar.workingPeriods.slice().sort((a, b) =>
      a.weekday.localeCompare(b.weekday) ||
      a.startMinuteOfDay - b.startMinuteOfDay ||
      a.endMinuteOfDay - b.endMinuteOfDay);
    const periodOrders = new Set<string>();
    periods.forEach((period, index) => {
      if (!Number.isInteger(period.startMinuteOfDay) ||
        !Number.isInteger(period.endMinuteOfDay) ||
        period.startMinuteOfDay < 0 ||
        period.endMinuteOfDay > 1440 ||
        period.startMinuteOfDay >= period.endMinuteOfDay) {
        throw new Error("Calendar working period is invalid.");
      }
      if (period.periodOrder !== undefined) {
        if (!Number.isInteger(period.periodOrder) || period.periodOrder <= 0) {
          throw new Error("Calendar working period order is invalid.");
        }
        const orderKey = `${period.weekday}|${period.periodOrder}`;
        if (periodOrders.has(orderKey)) throw new Error("Calendar working period orders must be unique per weekday.");
        periodOrders.add(orderKey);
      }
      const previous = periods[index - 1];
      if (previous && previous.weekday === period.weekday && previous.endMinuteOfDay > period.startMinuteOfDay) {
        throw new Error("Calendar working periods cannot overlap.");
      }
    });
  }

  public resolve(projectId: number, severity: TicketSeverity, asOf: Date, policies: readonly ISlaPolicyAdministrationRecord[], mappings: readonly ISlaProjectSlaMapping[]): ISlaResolutionResult {
    const date = asOf.toISOString().slice(0, 10);
    const mappingEffective = (from: string, to?: string): boolean =>
      from <= date && (!to || date < to);
    const choices = mappings.filter((mapping) => mapping.projectId === projectId && mapping.severity === severity && mappingEffective(mapping.effectiveFrom, mapping.effectiveTo)).map((mapping) => ({ mapping, policy: policies.find((policy) => policy.id === mapping.slaDefinitionId) })).filter((item): item is { mapping: ISlaProjectSlaMapping; policy: ISlaPolicyAdministrationRecord } => !!item.policy && item.policy.status === "Published" && isSlaEffectiveAt(item.policy.effectiveFrom, item.policy.effectiveTo, asOf));
    choices.sort((left, right) => left.mapping.priority - right.mapping.priority);
    if (choices.length > 1 && choices[0].mapping.priority === choices[1].mapping.priority) {
      throw new Error("Multiple effective SLA mappings have the same highest Priority for the project and severity.");
    }
    if (choices.length) return { kind: "Resolved", mapping: choices[0].mapping, policy: choices[0].policy };
    return { kind: "NotConfigured" };
  }

  public validateMappingPriorities(
    policies: readonly ISlaPolicyAdministrationRecord[],
    mappings: readonly ISlaProjectSlaMapping[],
  ): void {
    mappings.forEach((mapping, index) => {
      const policy = policies.find((item) => item.id === mapping.slaDefinitionId);
      if (!policy || policy.status !== "Published") return;
      mappings.slice(index + 1).forEach((other) => {
        const otherPolicy = policies.find((item) => item.id === other.slaDefinitionId);
        if (!otherPolicy || otherPolicy.status !== "Published") return;
        if (mapping.projectId === other.projectId &&
          mapping.severity === other.severity &&
          mapping.priority === other.priority &&
          doSlaEffectivePeriodsOverlap(
            mapping.effectiveFrom,
            mapping.effectiveTo,
            other.effectiveFrom,
            other.effectiveTo,
          )) {
          throw new Error("SLA mappings with the same Project, Severity and Priority cannot overlap.");
        }
      });
    });
  }
}
