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
  | { kind: "pause"; reason: string; note?: string }
  | { kind: "approvePause"; note?: string }
  | { kind: "rejectPause"; note: string }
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
  assignment?: {
    primaryAssigneeId: string;
    collaboratorIds: readonly string[];
    routingContext?: {
      domainKey?: string;
      specializationKey?: string;
      technologyKey?: string;
    };
  };
  content?: string;
}

export interface ITicketSlaTransitionInput {
  readonly ticket: ITicketReadModel;
  readonly command: ITicketCommandMeta & { ticketId: number };
  readonly operationType: string;
  readonly activityType: "Status" | "Approval" | "Assign";
  readonly actionCode: TicketPermissionActionCode;
  readonly changes: Record<string, unknown>;
  readonly targetStatus?: string;
  readonly waitingReason?: string;
  readonly slaStep?: SlaStep;
  readonly assignment?: {
    primaryAssigneeId: string;
    collaboratorIds: readonly string[];
    routingContext?: {
      domainKey?: string;
      specializationKey?: string;
      technologyKey?: string;
    };
  };
  readonly content?: string;
  readonly operationKeyOverride?: string;
  /** Set only by reconcile when the Ticket mutation is already committed. */
  readonly skipSlaStepIfChangesApplied?: boolean;
}

export interface ITicketSlaTransitionCoordinatorOptions {
  readonly store: ITicketCommandStore;
  readonly sla: ITicketSlaGateway;
  readonly appendActivity: (ticketId: number, type: string, command: ITicketCommandMeta, previous?: ITicketReadModel | string, next?: ITicketReadModel | string, content?: string, durationMinutes?: number, linksJson?: string, idempotencyKey?: string, persistenceState?: "Pending" | "Completed") => Promise<ITicketActivityWriteResult>;
  readonly canPerform: (action: TicketPermissionActionCode, actor: ITicketCommandMeta["actor"], ticket: ITicketReadModel) => Promise<boolean>;
  readonly notifyAssignment?: (ticketId: number, actorId: string) => Promise<void>;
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
    if (Number.isNaN(new Date(parsed.occurredAt).getTime())) return undefined;
    if (parsed.assignment && (parsed.operationType !== "AssignAndStart" ||
      typeof parsed.expectedVersion !== "string" || !parsed.expectedVersion ||
      (parsed.actionCode !== "ticket.assign" && parsed.actionCode !== "ticket.reassign") ||
      typeof parsed.assignment.primaryAssigneeId !== "string" || !parsed.assignment.primaryAssigneeId.trim() ||
      !Array.isArray(parsed.assignment.collaboratorIds) || !parsed.assignment.collaboratorIds.every((id) => typeof id === "string"))) return undefined;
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
  if (left == null && right == null) return true;
  if (left instanceof Date || right instanceof Date) {
    // SharePoint persists DateTime values with second-level precision, while
    // commands can contain milliseconds. Treat the persisted read-back as the
    // same business timestamp when it differs by no more than one second.
    return left instanceof Date && right instanceof Date &&
      Math.abs(left.getTime() - right.getTime()) <= 1000;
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
  .every(([key, value]) => key === "primaryAssigneeId" && typeof value === "string"
    ? ticket.primaryAssigneeId?.toLowerCase() === value.toLowerCase()
    : ticketValuesEqual(ticket[key as keyof ITicketReadModel], value));

// SharePoint may acknowledge a MERGE before the following GET sees the new
// projection. Assignment completion is intentionally strict, so give that
// read model a short bounded retry window before recording a false failure.
const ASSIGNMENT_READ_BACK_RETRY_DELAYS_MS = [100, 250] as const;

const waitForAssignmentReadBack = (delayMs: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, delayMs));

const assignmentParticipantsMatch = (
  ticket: ITicketReadModel,
  assignment: NonNullable<ITicketSlaTransitionInput["assignment"]>,
): boolean => {
  // Some command-store implementations deliberately omit participant
  // projection. In that case the participant repository remains the source of
  // truth and there is nothing to validate on this read model.
  if (ticket.participants === undefined) return true;
  const expected = [
    `${assignment.primaryAssigneeId.toLowerCase()}:Assignee`,
    ...assignment.collaboratorIds.map((email) => `${email.toLowerCase()}:Collaborator`),
  ].sort();
  const actual = ticket.participants
    .filter((participant) => participant.isActive && (participant.role === "Assignee" || participant.role === "Collaborator"))
    .map((participant) => `${participant.email.toLowerCase()}:${participant.role}`)
    .sort();
  return ticketValuesEqual(actual, expected);
};

const assignmentReadBackMatches = (
  ticket: ITicketReadModel | undefined,
  changes: Record<string, unknown>,
  assignment: NonNullable<ITicketSlaTransitionInput["assignment"]>,
): ticket is ITicketReadModel => Boolean(ticket &&
  ticketAlreadyHasChanges(ticket, changes) && assignmentParticipantsMatch(ticket, assignment));

const readAssignmentBackWithRetry = async (
  read: () => Promise<ITicketReadModel | undefined>,
  changes: Record<string, unknown>,
  assignment: NonNullable<ITicketSlaTransitionInput["assignment"]>,
): Promise<ITicketReadModel | undefined> => {
  let latest = await read();
  if (assignmentReadBackMatches(latest, changes, assignment)) return latest;
  for (const delayMs of ASSIGNMENT_READ_BACK_RETRY_DELAYS_MS) {
    await waitForAssignmentReadBack(delayMs);
    const retried = await read();
    if (retried) latest = retried;
    if (assignmentReadBackMatches(latest, changes, assignment)) return latest;
  }
  return latest;
};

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
      assignment: input.assignment,
      content: input.content,
    };
    const journal = await this.options.appendActivity(
      input.ticket.id,
      input.activityType,
      input.command,
      input.ticket,
      JSON.stringify(payload),
      input.content || `Ticket-SLA operation ${input.operationType}`,
      undefined,
      undefined,
      key,
      "Pending",
    );
    if (!input.assignment && journal.persistenceState === "Completed") return { ok: true, value: input.ticket };

    try {
      let expectedWriteVersion = input.ticket.version;
      // The just-written journal and the Ticket row are independent reads;
      // fetch them concurrently instead of one round-trip at a time.
      const [persisted, beforeSla] = await Promise.all([
        input.assignment ? this.options.store.getActivity?.(input.ticket.id, journal.id) : Promise.resolve(undefined),
        this.options.store.getById(input.ticket.id),
      ]);
      if (input.assignment) {
        const stored = parsePayload(persisted?.newValueJson);
        if (!stored?.assignment || !ticketValuesEqual(stored.assignment, input.assignment) ||
          !ticketValuesEqual(reviveChanges(stored.changes), input.changes)) {
          throw new Error("Phân bổ khác đã ghi journal cho phiên bản này. Hãy tải lại và tiếp tục thao tác đang chờ.");
        }
        expectedWriteVersion = stored.expectedVersion;
      }
      if (!beforeSla) throw new Error(`Ticket #${input.ticket.id} was not found.`);
      const hasExpectedChanges = ticketAlreadyHasChanges(beforeSla, input.changes);
      const versionChanged = Boolean(expectedWriteVersion && beforeSla.version && expectedWriteVersion !== beforeSla.version);
      if (versionChanged && !hasExpectedChanges) {
        throw new Error(`ConcurrencyConflict: Ticket #${input.ticket.id} đã thay đổi trước khi đồng bộ SLA.`);
      }
      if (journal.persistenceState === "Completed") {
        if (!hasExpectedChanges) throw new Error("Phân bổ đã hoàn tất nhưng Ticket đã thay đổi. Hãy tải lại.");
        return { ok: true, value: beforeSla };
      }

      if (input.assignment) {
        if (!this.options.store.synchronizeAssignmentParticipants || !this.options.store.updateActivityPersistenceState) {
          throw new Error("Assignment persistence and reconciliation are not configured.");
        }
        await this.options.store.synchronizeAssignmentParticipants(
          input.ticket.id, input.assignment.primaryAssigneeId, input.assignment.collaboratorIds,
        );
        // Participant synchronization happens before the Ticket row write,
        // so this read is only a concurrency guard. Do not require the final
        // assignment fields here; they are written below.
        const afterParticipants = await this.options.store.getById(input.ticket.id);
        if (!afterParticipants || (afterParticipants.version !== expectedWriteVersion && !ticketAlreadyHasChanges(afterParticipants, input.changes))) {
          throw new Error("ConcurrencyConflict: Ticket đã thay đổi trong khi đồng bộ người tham gia.");
        }
      }

      if (!(input.skipSlaStepIfChangesApplied && hasExpectedChanges)) {
        console.info("[TKT_SLA_TRANSITION_BEFORE_SLA_STEP]", JSON.stringify({
          ticketId: input.ticket.id,
          operationType: input.operationType,
          operationKey: key,
          correlationId: input.command.correlationId,
          targetStatus: input.targetStatus,
          expectedVersion: expectedWriteVersion,
          slaStep: input.slaStep,
        }));
        await this.runSlaStep(input.ticket, input.command, input.slaStep, key);
        console.info("[TKT_SLA_TRANSITION_AFTER_SLA_STEP]", JSON.stringify({
          ticketId: input.ticket.id,
          operationType: input.operationType,
          operationKey: key,
          correlationId: input.command.correlationId,
          targetStatus: input.targetStatus,
        }));
      } else {
        console.info("[TKT_SLA_TRANSITION_SLA_STEP_SKIPPED]", JSON.stringify({
          ticketId: input.ticket.id,
          operationType: input.operationType,
          operationKey: key,
          correlationId: input.command.correlationId,
          reason: "Ticket changes already applied",
        }));
      }
      const shouldUpdateTicket = Object.keys(input.changes).length > 0;
      const current = await this.options.store.getById(input.ticket.id);
      if (!current) throw new Error(`Ticket #${input.ticket.id} was not found after SLA synchronization.`);
      // Even collaborator-only changes consume the Ticket version. Otherwise a
      // later assignment would collide with this version's completed journal.
      const needsWrite = Boolean(input.assignment && current.version === expectedWriteVersion) || !ticketAlreadyHasChanges(current, input.changes);
      console.info("[TKT_SLA_TRANSITION_BEFORE_TICKET_WRITE]", JSON.stringify({
        ticketId: input.ticket.id,
        operationType: input.operationType,
        operationKey: key,
        correlationId: input.command.correlationId,
        expectedVersion: expectedWriteVersion,
        currentVersion: current.version,
        needsWrite,
        changeKeys: Object.keys(input.changes),
        targetStatus: input.targetStatus,
        firstResponseAt: input.changes.firstResponseAt instanceof Date
          ? input.changes.firstResponseAt.toISOString()
          : undefined,
      }));
      const updated = shouldUpdateTicket && needsWrite
        ? await this.options.store.update(input.ticket.id, input.changes, expectedWriteVersion)
        : current;
      console.info("[TKT_SLA_TRANSITION_AFTER_TICKET_WRITE]", JSON.stringify({
        ticketId: input.ticket.id,
        operationType: input.operationType,
        operationKey: key,
        correlationId: input.command.correlationId,
        status: updated.status,
        version: updated.version,
        firstResponseAt: updated.firstResponseAt?.toISOString(),
        assignedTeamId: updated.assignedTeamId,
        hasPrimaryAssignee: Boolean(updated.primaryAssigneeId),
      }));
      // SharePoint Ticket updates commonly return only the Ticket row. Reload
      // the aggregate before validating participant rows so completion is
      // based on persisted read-back rather than an incomplete update shape.
      const loadedReadBack = input.assignment
        ? await readAssignmentBackWithRetry(
          () => this.options.store.getById(input.ticket.id),
          input.changes,
          input.assignment,
        )
        : undefined;
      // Some command-store implementations return the updated Ticket row
      // without participant projection (or expose a stale lightweight row).
      // Keep the update response for field validation in that case; a real
      // participant projection is still treated as authoritative and must
      // match the requested assignment.
      const readBack = input.assignment && loadedReadBack &&
        (ticketAlreadyHasChanges(loadedReadBack, input.changes) || loadedReadBack.participants !== undefined)
        ? loadedReadBack
        : updated;
      if (input.assignment && !ticketAlreadyHasChanges(readBack, input.changes)) {
        throw new Error("Assignment Ticket read-back did not match the requested changes.");
      }
      if (input.assignment) {
        // The SharePoint store projects participants on read-back. A lighter
        // command-store implementation may intentionally omit that projection;
        // the synchronizeAssignmentParticipants call remains its persistence
        // contract, so only validate the exact set when it is available.
        if (!assignmentParticipantsMatch(readBack, input.assignment)) {
          throw new Error("Assignment participant read-back changed before completion.");
        }
      }
      try {
        await this.options.store.updateActivityPersistenceState?.(journal.id, "Completed", journal.version);
      } catch (error) {
        if (input.assignment) throw error;
        return { ok: true, value: updated, code: "CompletedWithWarnings", warning: `Ticket ${updated.ticketCode} đã đồng bộ nhưng journal SLA còn Pending (${input.command.correlationId}).` };
      }
      return { ok: true, value: readBack };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("[TKT_SLA_TRANSITION_FAILED]", JSON.stringify({
        ticketId: input.ticket.id,
        operationType: input.operationType,
        operationKey: key,
        correlationId: input.command.correlationId,
        error: message,
      }));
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
      if (!payload && activity.type === "Assign") return { ok: false, code: "RetryRequired", message: "Phân bổ cũ còn Pending; cần đối soát người tham gia trước khi tiếp tục." };
      if (!payload && activity.type !== "Status" && activity.type !== "Approval") continue;
      if (!payload) return { ok: false, code: "DataQualityConflict", message: `Activity #${activity.id || "?"} có journal SLA không hợp lệ.` };
      if (!(await this.options.canPerform(payload.actionCode, command.actor, ticket))) return { ok: false, code: "Forbidden", message: "Actor không có quyền đồng bộ operation SLA này." };
      const versionMatches = !payload.expectedVersion || payload.expectedVersion === ticket.version;
      const applied = ticketAlreadyHasChanges(ticket, reviveChanges(payload.changes));
      if (!versionMatches && !applied && (mode === "SafeOnly" || payload.assignment)) return { ok: false, code: "RetryRequired", message: "Ticket đã thay đổi; cần đối soát thao tác đang chờ trước khi tiếp tục." };
      if (!versionMatches && payload.targetStatus && ticket.status !== payload.targetStatus) {
        await this.options.appendActivity(ticket.id, "Status", command, ticket, JSON.stringify({ operationKey: payload.slaEventKey, outcome: "Superseded" }), "SLA operation bị thay thế bởi thay đổi mới.", undefined, undefined, `${payload.slaEventKey}:superseded`, "Completed");
        await this.options.store.updateActivityPersistenceState?.(activity.id as number, "Completed", activity.version);
        continue;
      }
      const result = await this.execute({
        ticket: { ...ticket, version: versionMatches ? ticket.version : ticket.version },
        command: { ...command, occurredAt: new Date(payload.occurredAt) },
        operationType: payload.operationType,
        activityType: payload.assignment ? "Assign" : activity.type === "Approval" ? "Approval" : "Status",
        actionCode: payload.actionCode,
        changes: payload.assignment ? reviveChanges(payload.changes) : Object.keys(payload.changes).length
          ? { ...reviveChanges(payload.changes), version: nextTicketVersion(ticket) }
          : {},
        targetStatus: payload.targetStatus,
        waitingReason: payload.waitingReason,
        slaStep: payload.slaStep,
        assignment: payload.assignment,
        content: payload.content,
        operationKeyOverride: payload.slaEventKey,
        skipSlaStepIfChangesApplied: !versionMatches && ticketAlreadyHasChanges(ticket, reviveChanges(payload.changes)),
      });
      if (!result.ok) return result;
      ticket = result.value || ticket;
      if (payload.assignment && this.options.notifyAssignment) {
        try { await this.options.notifyAssignment(ticket.id, command.actor.userId); } catch (_error) {
          return { ok: true, value: ticket, code: "CompletedWithWarnings", warning: "Phân bổ đã đồng bộ nhưng chưa gửi được thông báo." };
        }
      }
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
    // SLA starts only once a Severity exists (triage or OutOfScope). An
    // untriaged Ticket (e.g. cancelled while New) has no SLA to signal.
    if (!ticket.severityId) return Promise.resolve();
    if (step.kind === "pause") return this.options.sla.pause(ticket.id, step.reason, command.occurredAt, key, command.correlationId, step.note);
    if (step.kind === "approvePause") {
      if (!this.options.sla.approvePause) throw new Error("SLA pause approval gateway is not configured.");
      return this.options.sla.approvePause(ticket.id, command.occurredAt, step.note).then(() => undefined);
    }
    if (step.kind === "rejectPause") {
      if (!this.options.sla.rejectPause) throw new Error("SLA pause rejection gateway is not configured.");
      return this.options.sla.rejectPause(ticket.id, command.occurredAt, step.note);
    }
    if (step.kind === "resume") return this.options.sla.resume(ticket.id, command.occurredAt, key, command.correlationId);
    return this.options.sla.signalMilestone(ticket.id, step.milestone, command.occurredAt, key, command.correlationId);
  }
}

export { operationKey, parsePayload, reviveChanges, ticketAlreadyHasChanges };
