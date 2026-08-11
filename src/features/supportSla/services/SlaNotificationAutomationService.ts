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
import type { TicketSlaTarget } from "../models/ITicketSla";

const MINUTE_IN_MILLISECONDS = 60 * 1000;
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
    if (!projection || input.aggregate.snapshot.actuals.resolvedAt || projection.pauseReason) {
      return { candidates: [], issues: [] };
    }
    const candidates: ISlaNotificationOutboxRecord[] = [];
    const issues: ISlaNotificationEvaluation["issues"][number][] = [];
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
        const recipients = this.resolveRecipients(
          rule.recipients,
          rule.action,
          input.recipients,
        );
        if (!recipients.length) {
          issues.push({ warningRuleId: rule.id, code: "MISSING_RECIPIENT", message: `Warning rule ${rule.id} resolved no recipients.` });
          return;
        }
        candidates.push({
          idempotencyKey: this.key(
            input.aggregate.snapshot.ticketId,
            projection.policy.revisionLabel || projection.policy.version,
            rule.id,
            target,
            rule.action,
            input.channel || "Email",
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
          channel: input.channel || "Email",
          recipients,
          status: "Pending",
          retryCount: 0,
          maxRetries: input.maxRetries ?? DEFAULT_RETRY_POLICY.maxRetries,
          nextAttemptAt: input.asOf,
          createdAt: input.asOf,
          updatedAt: input.asOf,
        });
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
    if (!projection || projection.pauseReason || input.aggregate.snapshot.actuals.resolvedAt) return undefined;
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
          "Email",
        );
        if (!clock || completed.has(keyPrefix)) return dates;
        const elapsedMinutes = rule.thresholdPercent !== undefined
          ? Math.ceil(clock.targetMinutes * rule.thresholdPercent / 100)
          : Math.max(0, clock.targetMinutes - (rule.thresholdMinutes || 0));
        const actionAt = projection.calendarType === "BusinessHours"
          ? this.addBusinessMinutes(projection.startedAt, elapsedMinutes, input.calendar)
          : new Date(projection.startedAt.getTime() + elapsedMinutes * MINUTE_IN_MILLISECONDS);
        dates.push(actionAt <= input.asOf ? input.asOf : actionAt);
        return dates;
      }, [])
      .sort((left, right) => left.getTime() - right.getTime())[0];
  }

  private thresholdReached(rule: ISlaWarningPolicyDefinition, targetMinutes: number, remainingMinutes: number): boolean {
    if (rule.thresholdPercent !== undefined) {
      return (targetMinutes - remainingMinutes) / targetMinutes * 100 >= rule.thresholdPercent;
    }
    return remainingMinutes <= (rule.thresholdMinutes || 0);
  }

  private resolveRecipients(
    tokens: readonly string[],
    action: ISlaWarningPolicyDefinition["action"],
    context: ISlaRecipientContext,
  ): readonly string[] {
    const aliases: Readonly<Record<string, readonly string[]>> = {
      Assignee: context.assignee ? [context.assignee] : [],
      "Team Lead": context.teamLead ? [context.teamLead] : [],
      L1: context.l1 || [],
      L2: context.l2 || [],
      L3: context.l3 || [],
      Leadership: context.leadership || [],
    };
    const configuredTokens = tokens.length
      ? tokens
      : this.defaultRecipientTokens(action, context);
    return Array.from(new Set(configuredTokens.reduce<string[]>((items, token) => {
      const resolved = aliases[token] || (token.indexOf("@") > 0 ? [token] : []);
      return [...items, ...resolved.map((value) => value.trim().toLowerCase()).filter(Boolean)];
    }, [])));
  }

  /**
   * TSS_SLAWarnings stores the escalation action, not a recipient column.
   * Resolve the receiver from the Ticket/ADM workflow as specified by BA.
   */
  private defaultRecipientTokens(
    action: ISlaWarningPolicyDefinition["action"],
    context: ISlaRecipientContext,
  ): readonly string[] {
    switch (action) {
      case "EscalateL1": return ["L1"];
      case "EscalateL2": return ["L2"];
      case "EscalateL3": return ["L3"];
      case "Leadership": return ["Leadership"];
      case "Warn":
      default:
        return context.assignee ? ["Assignee"] : ["Team Lead"];
    }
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
  ): string {
    return [ticketId, policyRevision, ruleId, target, action, channel].join(":");
  }
}
