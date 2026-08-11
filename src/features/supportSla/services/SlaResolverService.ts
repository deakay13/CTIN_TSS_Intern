import type { IBusinessCalendar } from "../models/IBusinessCalendar";
import type { ISlaProjectSlaMapping, ISlaResolutionResult } from "../models/ISlaMapping";
import type { ISlaPolicyAdministrationRecord } from "../models/ISlaPolicyAdministration";
import type { TicketSeverity } from "@features/supportCore";
import { isSlaEffectiveAt } from "./SlaEffectivePeriodPolicy";

export default class SlaResolverService {
  public validateCalendar(calendar: IBusinessCalendar): void {
    if (!calendar.code.trim() || !calendar.name.trim() || !calendar.timeZone.trim()) throw new Error("Calendar code, name and timezone are required.");
    const holidays = new Set<string>();
    calendar.holidays.forEach((holiday) => { if (holidays.has(holiday.date)) throw new Error("Calendar cannot contain duplicate holidays."); holidays.add(holiday.date); });
    const specialWorkdays = new Set<string>();
    (calendar.specialWorkdays || []).forEach((day) => {
      if (specialWorkdays.has(day.date) || holidays.has(day.date)) {
        throw new Error("Calendar cannot contain duplicate holiday/special-workday dates.");
      }
      specialWorkdays.add(day.date);
    });
    const periods = calendar.workingPeriods.slice().sort((a, b) => a.weekday.localeCompare(b.weekday) || a.startMinuteOfDay - b.startMinuteOfDay);
    periods.forEach((period, index) => { if (period.startMinuteOfDay < 0 || period.endMinuteOfDay > 1440 || period.startMinuteOfDay >= period.endMinuteOfDay) throw new Error("Calendar working period is invalid."); const previous = periods[index - 1]; if (previous && previous.weekday === period.weekday && previous.endMinuteOfDay > period.startMinuteOfDay) throw new Error("Calendar working periods cannot overlap."); });
  }

  public resolve(projectId: number, severity: TicketSeverity, asOf: Date, policies: readonly ISlaPolicyAdministrationRecord[], mappings: readonly ISlaProjectSlaMapping[], priority?: number, _ticketType?: string, projectDefaultPolicyId?: number): ISlaResolutionResult {
    const date = asOf.toISOString().slice(0, 10);
    const mappingEffective = (from: string, to?: string): boolean =>
      from <= date && (!to || date < to);
    const choices = mappings.filter((mapping) => mapping.projectId === projectId && mapping.severity === severity && mappingEffective(mapping.effectiveFrom, mapping.effectiveTo)).map((mapping) => ({ mapping, policy: policies.find((policy) => policy.id === mapping.slaDefinitionId) })).filter((item): item is { mapping: ISlaProjectSlaMapping; policy: ISlaPolicyAdministrationRecord } => !!item.policy && item.policy.status === "Published" && isSlaEffectiveAt(item.policy.effectiveFrom, item.policy.effectiveTo, asOf)).sort((left, right) => {
      // A ticket priority is a caller preference; mapping Priority remains the
      // deterministic fallback when no exact mapping exists.
      if (typeof priority === "number") {
        const leftExact = left.mapping.priority === priority ? 0 : 1;
        const rightExact = right.mapping.priority === priority ? 0 : 1;
        if (leftExact !== rightExact) return leftExact - rightExact;
      }
      return left.mapping.priority - right.mapping.priority || right.mapping.effectiveFrom.localeCompare(left.mapping.effectiveFrom);
    });
    if (choices.length) return { kind: "Resolved", mapping: choices[0].mapping, policy: choices[0].policy };
    const projectDefault = projectDefaultPolicyId
      ? policies.find((policy) => policy.id === projectDefaultPolicyId && policy.status === "Published" && policy.severity === severity && isSlaEffectiveAt(policy.effectiveFrom, policy.effectiveTo, asOf))
      : policies
        .filter((policy) => policy.isDefault && policy.status === "Published" && policy.severity === severity && isSlaEffectiveAt(policy.effectiveFrom, policy.effectiveTo, asOf))
        .sort((left, right) => left.priority - right.priority)[0];
    if (projectDefault) return { kind: "Resolved", policy: projectDefault };
    return { kind: "NotConfigured" };
  }
}
