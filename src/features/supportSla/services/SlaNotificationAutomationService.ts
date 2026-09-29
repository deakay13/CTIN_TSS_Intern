import type {
  ISlaNextActionInput,
  ISlaNotificationEvaluation,
  ISlaNotificationEvaluationInput,
  ISlaNotificationOutboxRecord,
  ISlaNotificationRepository,
  ISlaRecipientContext,
  ISlaRetryPolicy,
} from "../models/ISlaNotification";
import type { ISlaWarningPolicyDefinition, SlaWarningMilestone } from "../models/ISlaPolicyAdministration";
import type { ITicketSlaTargetClock, TicketSlaTarget } from "../models/ITicketSla";
import { SLA_WORKING_DAY_MINUTES } from "./SlaDurationUnitPolicy";

const MINUTE_IN_MILLISECONDS = 60 * 1000;
const TERMINAL_TICKET_STATUSES = new Set(["Resolved", "Closed", "Cancelled"]);
const MILESTONE_TARGET: Readonly<Record<SlaWarningMilestone, TicketSlaTarget>> = {
  Response: "response",
  Onsite: "onsite",
  Workaround: "workaround",
  Resolution: "resolution",
};
const DEFAULT_RETRY_POLICY: ISlaRetryPolicy = {
  maxRetries: 5,
  baseDelayMinutes: 5,
  maxDelayMinutes: 240,
};

export default class SlaNotificationAutomationService {
  public evaluate(input: ISlaNotificationEvaluationInput): ISlaNotificationEvaluation {
    if (input.maxRetries !== undefined && (!Number.isInteger(input.maxRetries) || input.maxRetries <= 0)) {
      throw new Error("Notification maxRetries must be a positive integer.");
    }
    const projection = input.aggregate.snapshot.projection;
    if (!projection || input.aggregate.snapshot.actuals.resolvedAt || projection.pauseReason ||
      TERMINAL_TICKET_STATUSES.has(input.aggregate.snapshot.ticketStatus || "")) {
      return { candidates: [], issues: [] };
    }
    const candidates: ISlaNotificationOutboxRecord[] = [];
    const issues: ISlaNotificationEvaluation["issues"][number][] = [];
    const restartedCycleAt = input.aggregate.events.some((event) => event.type === "TICKET_REOPENED" &&
      Math.abs(event.occurredAt.getTime() - projection.startedAt.getTime()) <= 1000)
      ? projection.startedAt.toISOString()
      : undefined;
    input.rules
      .filter((rule) => rule.isActive && rule.slaDefinitionId === projection.policy.id)
      .forEach((rule) => {
        const target = MILESTONE_TARGET[rule.milestone];
        const targetReadModel = input.readModel.targets.find((item) => item.target === target);
        if (!targetReadModel) {
          issues.push({ warningRuleId: rule.id, code: "MISSING_TARGET", message: `SLA target '${target}' is not configured.` });
          return;
        }
        if (targetReadModel.actualAt || !this.thresholdReached(rule, targetReadModel.targetMinutes, targetReadModel.remainingMinutes)) return;
        const recipients = this.resolveRecipients(rule, input.recipients);
        if (!recipients.length) {
          issues.push({ warningRuleId: rule.id, code: "MISSING_RECIPIENT", message: `Warning rule ${rule.id} resolved no recipients.` });
          return;
        }
        const channels = input.channel ? [input.channel] : rule.notificationChannels;
        channels.forEach((channel) => candidates.push({
          idempotencyKey: this.key(
            input.aggregate.snapshot.ticketId,
            projection.policy.revisionLabel || projection.policy.version,
            rule.id,
            target,
            rule.action,
            channel,
            restartedCycleAt,
          ),
          ticketSlaId: input.aggregate.snapshot.id,
          ticketId: input.aggregate.snapshot.ticketId,
          ticketCode: input.aggregate.snapshot.ticketCode,
          projectId: input.aggregate.snapshot.projectId,
          policyId: projection.policy.id,
          policyRevisionLabel: projection.policy.revisionLabel,
          policyVersion: projection.policy.version,
          warningRuleId: rule.id,
          target,
          action: rule.action,
          channel,
          recipients,
          status: "Pending",
          retryCount: 0,
          maxRetries: input.maxRetries ?? DEFAULT_RETRY_POLICY.maxRetries,
          nextAttemptAt: input.asOf,
          createdAt: input.asOf,
          updatedAt: input.asOf,
        }));
      });
    return { candidates, issues };
  }

  public async enqueue(
    repository: ISlaNotificationRepository,
    candidates: readonly ISlaNotificationOutboxRecord[],
  ): Promise<{ created: number; existing: number }> {
    let created = 0;
    let existing = 0;
    for (const candidate of candidates) {
      const result = await repository.appendIfAbsent(candidate);
      if (result.created) created += 1;
      else existing += 1;
    }
    return { created, existing };
  }

  public markSent(record: ISlaNotificationOutboxRecord, sentAt: Date): ISlaNotificationOutboxRecord {
    if (record.status === "Sent") return record;
    if (record.status === "DeadLetter") throw new Error("Dead-letter notification cannot be marked sent without replay.");
    return { ...record, status: "Sent", sentAt, nextAttemptAt: undefined, lastError: undefined, updatedAt: sentAt };
  }

  public markFailed(
    record: ISlaNotificationOutboxRecord,
    error: string,
    failedAt: Date,
    retryPolicy: ISlaRetryPolicy = DEFAULT_RETRY_POLICY,
  ): ISlaNotificationOutboxRecord {
    if (record.status === "Sent") throw new Error("Sent notification cannot be failed.");
    if (!error.trim()) throw new Error("Notification failure requires an error message.");
    if (
      !Number.isInteger(retryPolicy.maxRetries) ||
      retryPolicy.maxRetries <= 0 ||
      retryPolicy.baseDelayMinutes <= 0 ||
      retryPolicy.maxDelayMinutes < retryPolicy.baseDelayMinutes
    ) {
      throw new Error("Notification retry policy is invalid.");
    }
    const retryCount = record.retryCount + 1;
    const maxRetries = Math.min(record.maxRetries, retryPolicy.maxRetries);
    if (retryCount >= maxRetries) {
      return { ...record, status: "DeadLetter", retryCount, maxRetries, nextAttemptAt: undefined, lastError: error.trim(), updatedAt: failedAt };
    }
    const delay = Math.min(retryPolicy.maxDelayMinutes, retryPolicy.baseDelayMinutes * Math.pow(2, retryCount - 1));
    return {
      ...record,
      status: "Failed",
      retryCount,
      maxRetries,
      nextAttemptAt: new Date(failedAt.getTime() + delay * MINUTE_IN_MILLISECONDS),
      lastError: error.trim(),
      updatedAt: failedAt,
    };
  }

  public replay(record: ISlaNotificationOutboxRecord, actorReason: string, replayAt: Date): ISlaNotificationOutboxRecord {
    if (record.status !== "DeadLetter") throw new Error("Only a dead-letter notification can be replayed.");
    if (!actorReason.trim()) throw new Error("Notification replay requires a reason.");
    return {
      ...record,
      status: "Pending",
      retryCount: 0,
      nextAttemptAt: replayAt,
      sentAt: undefined,
      lastError: `Replay: ${actorReason.trim()}`,
      updatedAt: replayAt,
    };
  }

  public getNextActionAt(input: ISlaNextActionInput): Date | undefined {
    const projection = input.aggregate.snapshot.projection;
    if (!projection || projection.pauseReason || input.aggregate.snapshot.actuals.resolvedAt ||
      TERMINAL_TICKET_STATUSES.has(input.aggregate.snapshot.ticketStatus || "")) return undefined;
    if (projection.calendarType === "BusinessHours" &&
      (!input.calendar || input.calendar.kind !== "BusinessHours")) {
      return undefined;
    }
    const completed = new Set(input.completedKeys || []);
    return input.rules
      .filter((rule) => rule.isActive && rule.slaDefinitionId === projection.policy.id)
      .reduce<Date[]>((dates, rule) => {
        const target = MILESTONE_TARGET[rule.milestone];
        const clock = projection.clocks[target];
        const keyPrefix = this.key(
          input.aggregate.snapshot.ticketId,
          projection.policy.revisionLabel || projection.policy.version,
          rule.id,
          target,
          rule.action,
          rule.notificationChannels[0],
        );
        if (!clock || completed.has(keyPrefix)) return dates;
        const actionAt = this.actionAt(
          clock,
          projection.calendarType,
          rule.thresholdMinutes,
          input.calendar,
        );
        dates.push(actionAt <= input.asOf ? input.asOf : actionAt);
        return dates;
      }, [])
      .sort((left, right) => left.getTime() - right.getTime())[0];
  }

  private thresholdReached(rule: ISlaWarningPolicyDefinition, targetMinutes: number, remainingMinutes: number): boolean {
    const elapsedMinutes = Math.max(0, targetMinutes - remainingMinutes);
    return elapsedMinutes >= rule.thresholdMinutes;
  }

  private actionAt(
    clock: ITicketSlaTargetClock,
    calendarType: "AlwaysOn" | "BusinessHours",
    thresholdMinutes: number,
    calendar: ISlaNextActionInput["calendar"],
  ): Date {
    if (calendarType === "BusinessHours") {
      return this.addBusinessMinutes(clock.clock.startedAt, thresholdMinutes, calendar);
    }
    return new Date(
      clock.dueAt.getTime() - (clock.targetMinutes - thresholdMinutes) * MINUTE_IN_MILLISECONDS,
    );
  }

  private resolveRecipients(
    rule: ISlaWarningPolicyDefinition,
    context: ISlaRecipientContext,
  ): readonly string[] {
    return Array.from(new Set(rule.recipientTargets.reduce<string[]>((items, target) => {
      if (target === "Leadership" && rule.action !== "Leadership") return items;
      const resolved = context.targets[target] || [];
      return [...items, ...resolved.map((value) => value.trim().toLowerCase()).filter(Boolean)];
    }, [])));
  }

  private addBusinessMinutes(startAt: Date, minutes: number, calendar: ISlaNextActionInput["calendar"]): Date {
    if (!calendar || calendar.kind !== "BusinessHours") {
      throw new Error("Business-hours notification schedule requires its pinned calendar.");
    }
    return calendar.addWorkingMinutes(startAt, minutes);
  }

  private key(
    ticketId: number,
    policyRevision: string | number,
    ruleId: number,
    target: TicketSlaTarget,
    action: string,
    channel: string,
    restartedCycleAt?: string,
  ): string {
    return [ticketId, policyRevision, ruleId, target, action, channel, ...(restartedCycleAt ? [restartedCycleAt] : [])].join(":");
  }
}
