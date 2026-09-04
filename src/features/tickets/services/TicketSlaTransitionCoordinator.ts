import type { ITicketCommandStore } from "../contracts/ITicketCommandStore";
import type {
  ITicketActivityWriteResult,
  ITicketCommandMeta,
  ITicketCommandResult,
  ITicketReadModel,
  TicketSlaReconcileMode,
} from "../contracts/ITicketContracts";
import type { ITicketSlaGateway } from "../contracts/ITicketDependencyGateways";
import type { TicketPermissionActionCode } from "../contracts/TicketAuthorization";
import { nextTicketVersion } from "./policies/TicketVersionPolicy";

type SlaStep =
  | { kind: "pause"; reason: string }
  | { kind: "resume" }
  | { kind: "milestone"; milestone: string }
  | { kind: "startOutOfScope"; slaCode: string; occurredAt?: string }
  | { kind: "startCorrected"; projectId: number; severityId: number; occurredAt?: string };

interface JournalPayload {
  schemaVersion: 1;
  operationType: string;
  actionCode: TicketPermissionActionCode;
  expectedVersion?: string;
  targetStatus?: string;
  waitingReason?: string;
  occurredAt: string;
  slaEventKey: string;
  changes: Record<string, unknown>;
  slaStep?: SlaStep;
}

export interface ITicketSlaTransitionInput {
  readonly ticket: ITicketReadModel;
  readonly command: ITicketCommandMeta & { ticketId: number };
  readonly operationType: string;
  readonly activityType: "Status" | "Approval";
  readonly actionCode: TicketPermissionActionCode;
  readonly changes: Record<string, unknown>;
  readonly targetStatus?: string;
  readonly waitingReason?: string;
  readonly slaStep?: SlaStep;
  readonly operationKeyOverride?: string;
  /** Set only by reconcile when the Ticket mutation is already committed. */
  readonly skipSlaStepIfChangesApplied?: boolean;
}

export interface ITicketSlaTransitionCoordinatorOptions {
  readonly store: ITicketCommandStore;
  readonly sla: ITicketSlaGateway;
  readonly appendActivity: (ticketId: number, type: string, command: ITicketCommandMeta, previous?: ITicketReadModel | string, next?: ITicketReadModel | string, content?: string, durationMinutes?: number, linksJson?: string, idempotencyKey?: string, persistenceState?: "Pending" | "Completed") => Promise<ITicketActivityWriteResult>;
  readonly canPerform: (action: TicketPermissionActionCode, actor: ITicketCommandMeta["actor"], ticket: ITicketReadModel) => Promise<boolean>;
}

const operationKey = (ticketId: number, operationType: string, correlationId: string): string =>
  `ticket-sla:${ticketId}:${operationType}:${correlationId}`;

const parsePayload = (value?: string): JournalPayload | undefined => {
  if (!value) return undefined;
  try {
    const parsed = JSON.parse(value) as Partial<JournalPayload>;
    if (parsed.schemaVersion !== 1 || typeof parsed.operationType !== "string" ||
      typeof parsed.actionCode !== "string" || typeof parsed.occurredAt !== "string" ||
      typeof parsed.slaEventKey !== "string" || !parsed.changes || typeof parsed.changes !== "object") return undefined;
    return parsed as JournalPayload;
  } catch (_error) {
    return undefined;
  }
};

const reviveChanges = (changes: Record<string, unknown>): Record<string, unknown> => {
  const dateFields = new Set(["firstResponseAt", "resolvedAt", "closedAt", "onsiteAt", "workaroundAt"]);
  return Object.keys(changes).reduce<Record<string, unknown>>((result, key) => {
    const value = changes[key];
    result[key] = dateFields.has(key) && typeof value === "string" ? new Date(value) : value;
    return result;
  }, {});
};

const ticketValuesEqual = (left: unknown, right: unknown): boolean => {
  if (left instanceof Date || right instanceof Date) {
    return left instanceof Date && right instanceof Date && left.getTime() === right.getTime();
  }
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right) && left.length === right.length &&
      left.every((value, index) => ticketValuesEqual(value, right[index]));
  }
  if (left && right && typeof left === "object" && typeof right === "object") {
    const leftRecord = left as Record<string, unknown>;
    const rightRecord = right as Record<string, unknown>;
    const keys = new Set([...Object.keys(leftRecord), ...Object.keys(rightRecord)]);
    return Array.from(keys).every((key) => ticketValuesEqual(leftRecord[key], rightRecord[key]));
  }
  return left === right;
};

/** Returns true when SharePoint already reflects the requested business fields. */
const ticketAlreadyHasChanges = (
  ticket: ITicketReadModel,
  changes: Record<string, unknown>,
): boolean => Object.entries(changes)
  .filter(([key]) => key !== "version")
  .every(([key, value]) => ticketValuesEqual(ticket[key as keyof ITicketReadModel], value));

export class TicketSlaTransitionCoordinator {
  public constructor(private readonly options: ITicketSlaTransitionCoordinatorOptions) {}

  public async execute(input: ITicketSlaTransitionInput): Promise<ITicketCommandResult<ITicketReadModel>> {
    const key = input.operationKeyOverride || operationKey(input.ticket.id, input.operationType, input.command.correlationId);
    const payload: JournalPayload = {
      schemaVersion: 1,
      operationType: input.operationType,
      actionCode: input.actionCode,
      expectedVersion: input.ticket.version,
      targetStatus: input.targetStatus,
      waitingReason: input.waitingReason,
      occurredAt: input.command.occurredAt.toISOString(),
      slaEventKey: key,
      changes: input.changes,
      slaStep: input.slaStep,
    };
    const journal = await this.options.appendActivity(
      input.ticket.id,
      input.activityType,
      input.command,
      input.ticket,
      JSON.stringify(payload),
      `Ticket-SLA operation ${input.operationType}`,
      undefined,
      undefined,
      key,
      "Pending",
    );
    if (journal.persistenceState === "Completed") return { ok: true, value: input.ticket };

    try {
      const beforeSla = await this.options.store.getById(input.ticket.id);
      if (!beforeSla) throw new Error(`Ticket #${input.ticket.id} was not found.`);
      const hasExpectedChanges = ticketAlreadyHasChanges(beforeSla, input.changes);
      const versionChanged = Boolean(input.ticket.version && beforeSla.version && input.ticket.version !== beforeSla.version);
      if (versionChanged && !hasExpectedChanges) {
        throw new Error(`ConcurrencyConflict: Ticket #${input.ticket.id} đã thay đổi trước khi đồng bộ SLA.`);
      }

      if (!(input.skipSlaStepIfChangesApplied && hasExpectedChanges)) {
        await this.runSlaStep(input.ticket, input.command, input.slaStep, key);
      }
      const shouldUpdateTicket = Object.keys(input.changes).length > 0;
      const current = await this.options.store.getById(input.ticket.id);
      if (!current) throw new Error(`Ticket #${input.ticket.id} was not found after SLA synchronization.`);
      const updated = shouldUpdateTicket && !ticketAlreadyHasChanges(current, input.changes)
        ? await this.options.store.update(input.ticket.id, input.changes, input.ticket.version)
        : current;
      try {
        await this.options.store.updateActivityPersistenceState?.(journal.id, "Completed", journal.version);
      } catch (error) {
        return { ok: true, value: updated, code: "CompletedWithWarnings", warning: `Ticket ${updated.ticketCode} đã đồng bộ nhưng journal SLA còn Pending (${input.command.correlationId}).` };
      }
      return { ok: true, value: updated };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      try {
        await this.options.appendActivity(
          input.ticket.id,
          input.activityType,
          input.command,
          input.ticket,
          JSON.stringify({ operationKey: key, outcome: "RetryRequired", error: message }),
          `Ticket-SLA operation chưa hoàn tất: ${message}`,
          undefined,
          undefined,
          `${key}:failure`,
          "Completed",
        );
      } catch (_auditError) {
        // Keep the original Pending journal when the failure audit itself is unavailable.
      }
      return {
        ok: false,
        code: "RetryRequired",
        message: `Ticket-SLA operation đang chờ đồng bộ lại (${input.command.correlationId}): ${message}`,
      };
    }
  }

  public async reconcile(ticket: ITicketReadModel, command: ITicketCommandMeta & { ticketId: number }, mode: TicketSlaReconcileMode): Promise<ITicketCommandResult<ITicketReadModel>> {
    const pending = this.options.store.listPendingActivities
      ? await this.options.store.listPendingActivities(ticket.id)
      : (await this.options.store.listActivities?.(ticket.id) || []).filter((activity) => activity.persistenceState === "Pending");
    if (!pending.length) return { ok: true, value: ticket };
    for (const activity of pending) {
      const payload = parsePayload(activity.newValueJson);
      if (!payload) return { ok: false, code: "DataQualityConflict", message: `Activity #${activity.id || "?"} có journal SLA không hợp lệ.` };
      if (!(await this.options.canPerform(payload.actionCode, command.actor, ticket))) return { ok: false, code: "Forbidden", message: "Actor không có quyền đồng bộ operation SLA này." };
      const versionMatches = !payload.expectedVersion || payload.expectedVersion === ticket.version;
      if (!versionMatches && mode === "SafeOnly") return { ok: false, code: "RetryRequired", message: "Ticket đã thay đổi; cần xác nhận đồng bộ thủ công." };
      if (!versionMatches && payload.targetStatus && ticket.status !== payload.targetStatus) {
        await this.options.appendActivity(ticket.id, "Status", command, ticket, JSON.stringify({ operationKey: payload.slaEventKey, outcome: "Superseded" }), "SLA operation bị thay thế bởi thay đổi mới.", undefined, undefined, `${payload.slaEventKey}:superseded`, "Completed");
        await this.options.store.updateActivityPersistenceState?.(activity.id as number, "Completed", activity.version);
        continue;
      }
      const result = await this.execute({
        ticket: { ...ticket, version: versionMatches ? ticket.version : ticket.version },
        command,
        operationType: payload.operationType,
        activityType: activity.type === "Approval" ? "Approval" : "Status",
        actionCode: payload.actionCode,
        changes: Object.keys(payload.changes).length
          ? { ...reviveChanges(payload.changes), version: nextTicketVersion(ticket) }
          : {},
        targetStatus: payload.targetStatus,
        waitingReason: payload.waitingReason,
        slaStep: payload.slaStep,
        operationKeyOverride: payload.slaEventKey,
        skipSlaStepIfChangesApplied: !versionMatches && ticketAlreadyHasChanges(ticket, reviveChanges(payload.changes)),
      });
      if (!result.ok) return result;
    }
    return { ok: true, value: (await this.options.store.getById(ticket.id)) || ticket };
  }

  private runSlaStep(ticket: ITicketReadModel, command: ITicketCommandMeta, step: SlaStep | undefined, key: string): Promise<void> {
    if (!step) return Promise.resolve();
    if (ticket.slaSnapshot?.state === "NotConfigured" || ticket.slaSnapshot?.state === "Not Configured") {
      return Promise.resolve();
    }
    if (step.kind === "startOutOfScope") {
      if (!this.options.sla.startOutOfScope) throw new Error("SLA OutOfScope gateway is not configured.");
      return this.options.sla.startOutOfScope(ticket, step.slaCode).then(() => undefined);
    }
    if (step.kind === "startCorrected") {
      if (!this.options.sla.startCorrected) throw new Error("SLA corrected-scope gateway is not configured.");
      const occurredAt = step.occurredAt ? new Date(step.occurredAt) : command.occurredAt;
      return this.options.sla.startCorrected(
        ticket,
        step.projectId,
        step.severityId,
        Number.isNaN(occurredAt.getTime()) ? command.occurredAt : occurredAt,
      ).then(() => undefined);
    }
    if (step.kind === "pause") return this.options.sla.pause(ticket.id, step.reason, command.occurredAt, key, command.correlationId);
    if (step.kind === "resume") return this.options.sla.resume(ticket.id, command.occurredAt, key, command.correlationId);
    return this.options.sla.signalMilestone(ticket.id, step.milestone, command.occurredAt, key, command.correlationId);
  }
}

export { operationKey, parsePayload };
