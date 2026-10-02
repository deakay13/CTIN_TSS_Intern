import type {
  IDecideSlaPauseInput,
  IRecalculateTicketSlaInput,
  IRequestSlaPauseInput,
  IResumeSlaInput,
  ISlaCommandActor,
  ISlaPauseRecord,
  ISlaRecalculationAudit,
  SlaTicketWorkflowStatus,
} from "../models/ISlaControlWorkflow";
import type {
  ITicketSlaAggregate,
  ITicketSlaEvent,
  ITicketSlaSnapshot,
  TicketSlaEventType,
} from "../models/ITicketSlaLifecycle";
import type { SlaPauseReason } from "../models/ITicketSla";
import TicketSlaLifecycleService from "./TicketSlaLifecycleService";
import TicketSlaProjectionService from "./TicketSlaProjectionService";

const TERMINAL_STATUSES: readonly SlaTicketWorkflowStatus[] = ["Resolved", "Closed", "Cancelled"];
const PAUSE_STATUSES: readonly SlaTicketWorkflowStatus[] = ["WaitingCustomer", "WaitingVendor", "InternalBlocker", "ApprovedHold"];

export default class SlaControlWorkflowService {
  public constructor(
    private readonly lifecycle = new TicketSlaLifecycleService(),
    private readonly projector = new TicketSlaProjectionService(),
  ) {}

  public requestPause(aggregate: ITicketSlaAggregate, input: IRequestSlaPauseInput): ITicketSlaAggregate {
    this.requireAggregateOpen(aggregate);
    this.requireProjection(aggregate);
    this.requireNotTerminal(input.ticketStatus);
    this.requireRole(input.actor, ["SupportEngineer", "TeamLead", "SlaAdmin"], "gửi yêu cầu tạm dừng SLA");
    if (PAUSE_STATUSES.indexOf(input.ticketStatus) < 0) {
      throw new Error("Trạng thái Ticket hiện tại không cho phép gửi yêu cầu tạm dừng SLA.");
    }
    if (!input.reason.trim()) throw new Error("Vui lòng nhập lý do tạm dừng SLA.");
    if (input.occurredAt < aggregate.snapshot.projection!.startedAt) {
      throw new Error("Thời điểm yêu cầu tạm dừng không được trước thời điểm SLA bắt đầu.");
    }
    if (aggregate.snapshot.activePause) throw new Error("Ticket SLA đã có một yêu cầu tạm dừng đang xử lý.");
    const pause: ISlaPauseRecord = {
      requestKey: [aggregate.snapshot.ticketId, "pause", input.occurredAt.toISOString()].join(":"),
      status: "PendingApproval",
      ticketStatus: input.ticketStatus as ISlaPauseRecord["ticketStatus"],
      reason: input.reason.trim(),
      requestedBy: { ...input.actor },
      requestedAt: input.occurredAt,
    };
    const snapshot: ITicketSlaSnapshot = {
      ...aggregate.snapshot,
      activePause: pause,
      updatedAt: input.occurredAt,
    };
    return this.append(aggregate, snapshot, this.event(snapshot, "SLA_PAUSE_REQUESTED", input.actor, input.occurredAt, pause.reason));
  }

  public approvePause(aggregate: ITicketSlaAggregate, input: IDecideSlaPauseInput): ITicketSlaAggregate {
    this.requireAggregateOpen(aggregate);
    const projection = this.requireProjection(aggregate);
    const pause = this.requirePendingPause(aggregate);
    this.requireRole(input.actor, ["TeamLead", "SlaAdmin"], "phê duyệt yêu cầu tạm dừng SLA");
    // SLA Admin may create an urgent pause request and approve it directly.
    // Team Lead and other roles must still approve requests raised by somebody else.
    if (pause.requestedBy.id === input.actor.id && input.actor.role !== "SlaAdmin") {
      throw new Error("Người gửi yêu cầu không được tự phê duyệt yêu cầu đó.");
    }
    if (input.occurredAt < pause.requestedAt) throw new Error("Thời điểm phê duyệt không được trước thời điểm gửi yêu cầu.");
    const approved: ISlaPauseRecord = {
      ...pause,
      status: "Approved",
      decidedBy: { ...input.actor },
      decidedAt: input.occurredAt,
      decisionNote: input.note?.trim(),
      pausedAt: input.occurredAt,
    };
    const snapshot: ITicketSlaSnapshot = {
      ...aggregate.snapshot,
      projection: this.projector.pause(projection, this.pauseReason(pause.ticketStatus), input.occurredAt),
      activePause: approved,
      updatedAt: input.occurredAt,
    };
    const approvedAggregate = this.append(
      aggregate,
      snapshot,
      this.event(snapshot, "SLA_PAUSE_APPROVED", input.actor, input.occurredAt, input.note),
    );
    return this.append(
      approvedAggregate,
      snapshot,
      this.event(snapshot, "SLA_PAUSED", input.actor, input.occurredAt, approved.reason),
    );
  }

  public rejectPause(aggregate: ITicketSlaAggregate, input: IDecideSlaPauseInput): ITicketSlaAggregate {
    this.requireAggregateOpen(aggregate);
    this.requirePendingPause(aggregate);
    this.requireRole(input.actor, ["TeamLead", "SlaAdmin"], "từ chối yêu cầu tạm dừng SLA");
    if (
      aggregate.snapshot.activePause!.requestedBy.id === input.actor.id &&
      input.actor.role !== "SlaAdmin"
    ) {
      throw new Error("Người gửi yêu cầu không được tự quyết định yêu cầu đó.");
    }
    if (input.occurredAt < aggregate.snapshot.activePause!.requestedAt) {
      throw new Error("Thời điểm từ chối không được trước thời điểm gửi yêu cầu.");
    }
    if (!input.note?.trim()) throw new Error("Vui lòng nhập lý do từ chối yêu cầu tạm dừng SLA.");
    const rejected: ISlaPauseRecord = {
      ...aggregate.snapshot.activePause!,
      status: "Rejected",
      decidedBy: { ...input.actor },
      decidedAt: input.occurredAt,
      decisionNote: input.note.trim(),
    };
    const snapshot: ITicketSlaSnapshot = {
      ...aggregate.snapshot,
      activePause: undefined,
      pauseHistory: [...aggregate.snapshot.pauseHistory, rejected],
      updatedAt: input.occurredAt,
    };
    return this.append(aggregate, snapshot, this.event(snapshot, "SLA_PAUSE_REJECTED", input.actor, input.occurredAt, rejected.decisionNote, rejected.requestKey));
  }

  public resume(aggregate: ITicketSlaAggregate, input: IResumeSlaInput): ITicketSlaAggregate {
    this.requireAggregateOpen(aggregate);
    const projection = this.requireProjection(aggregate);
    this.requireNotTerminal(input.ticketStatus);
    this.requireRole(input.actor, ["TeamLead", "SlaAdmin"], "tiếp tục SLA");
    if (input.ticketStatus !== "InProgress") {
      throw new Error("Ticket phải ở trạng thái Đang xử lý trước khi tiếp tục SLA.");
    }
    const pause = aggregate.snapshot.activePause;
    if (!pause || pause.status !== "Approved" || !pause.pausedAt || !projection.pauseReason) {
      throw new Error("Ticket SLA không có yêu cầu tạm dừng đã được phê duyệt để tiếp tục.");
    }
    if (input.occurredAt < pause.pausedAt) throw new Error("Thời điểm tiếp tục SLA không được trước thời điểm tạm dừng.");
    const resumedProjection = this.projector.resume(projection, input.occurredAt, input.calendar);
    const resumed: ISlaPauseRecord = {
      ...pause,
      status: "Resumed",
      resumedBy: { ...input.actor },
      resumedAt: input.occurredAt,
    };
    const detail = this.deadlineChangeDetail(projection, resumedProjection);
    const candidateSnapshot: ITicketSlaSnapshot = {
      ...aggregate.snapshot,
      projection: resumedProjection,
      activePause: undefined,
      pauseHistory: [...aggregate.snapshot.pauseHistory, resumed],
      updatedAt: input.occurredAt,
    };
    const snapshot = this.lifecycle.evaluate(
      { snapshot: candidateSnapshot, events: [] },
      input.occurredAt,
      input.actor.displayName,
      input.calendar,
    ).snapshot;
    return this.append(aggregate, snapshot, this.event(snapshot, "SLA_RESUMED", input.actor, input.occurredAt, detail, resumed.requestKey));
  }

  public recalculate(aggregate: ITicketSlaAggregate, input: IRecalculateTicketSlaInput): ITicketSlaAggregate {
    this.requireAggregateOpen(aggregate);
    const before = this.requireProjection(aggregate);
    this.requireNotTerminal(input.ticketStatus);
    this.requireRole(input.actor, ["TeamLead", "SlaAdmin"], "tính lại SLA");
    if (input.occurredAt < before.startedAt) {
      throw new Error("Thời điểm tính lại SLA không được trước thời điểm SLA bắt đầu.");
    }
    if (!input.reason.trim()) throw new Error("Vui lòng nhập lý do tính lại SLA.");
    if (aggregate.snapshot.activePause || before.pauseReason) {
      throw new Error("Không thể tính lại SLA khi SLA đang tạm dừng hoặc yêu cầu tạm dừng đang chờ xử lý.");
    }
    const recalculated = this.lifecycle.start({
      ticketId: aggregate.snapshot.ticketId,
      ticketCode: aggregate.snapshot.ticketCode,
      projectId: aggregate.snapshot.projectId,
      severity: aggregate.snapshot.severity,
      openedAt: before.startedAt,
      resolveAt: input.occurredAt,
      actor: input.actor.displayName,
      policies: input.policies,
      mappings: input.mappings,
      projectionCalendar: input.projectionCalendar,
      businessCalendar: input.businessCalendar,
      warningPercent: input.warningPercent,
      riskPercent: input.riskPercent,
    });
    const candidateSnapshot: ITicketSlaSnapshot = {
      ...recalculated.snapshot,
      id: aggregate.snapshot.id,
      actuals: { ...aggregate.snapshot.actuals },
      pauseHistory: aggregate.snapshot.pauseHistory.slice(),
      createdAt: aggregate.snapshot.createdAt,
    };
    const evaluated = this.lifecycle.evaluate(
      { snapshot: candidateSnapshot, events: [] },
      input.occurredAt,
      input.actor.displayName,
      input.projectionCalendar,
    );
    const after = evaluated.snapshot.projection;
    if (!after) throw new Error("Không tìm thấy policy Đã phát hành phù hợp để tính lại SLA.");
    const beforeRevision = before.policy.revisionLabel ||
      String(before.policy.version);
    const afterRevision = after.policy.revisionLabel ||
      String(after.policy.version);
    if (before.policy.id === after.policy.id && beforeRevision === afterRevision) {
      throw new Error("Tính lại SLA yêu cầu policy hoặc phiên bản khác với phiên bản đang áp dụng.");
    }
    const audit: ISlaRecalculationAudit = {
      reason: input.reason.trim(),
      actor: { ...input.actor },
      occurredAt: input.occurredAt,
      beforePolicyId: before.policy.id,
      beforePolicyCode: before.policy.code,
      beforePolicyRevisionLabel: before.policy.revisionLabel,
      beforePolicyVersion: before.policy.version,
      afterPolicyId: after.policy.id,
      afterPolicyCode: after.policy.code,
      afterPolicyRevisionLabel: after.policy.revisionLabel,
      afterPolicyVersion: after.policy.version,
    };
    const snapshot: ITicketSlaSnapshot = {
      ...evaluated.snapshot,
      updatedAt: input.occurredAt,
      lastRecalculation: audit,
    };
    return this.append(
      aggregate,
      snapshot,
      this.event(
        snapshot,
        "SLA_RECALCULATED",
        input.actor,
        input.occurredAt,
        JSON.stringify({
          reason: audit.reason,
          before: {
            id: audit.beforePolicyId,
            code: audit.beforePolicyCode,
            revisionLabel: audit.beforePolicyRevisionLabel,
            version: audit.beforePolicyVersion,
          },
          after: {
            id: audit.afterPolicyId,
            code: audit.afterPolicyCode,
            revisionLabel: audit.afterPolicyRevisionLabel,
            version: audit.afterPolicyVersion,
          },
        }),
      ),
    );
  }

  private requireProjection(aggregate: ITicketSlaAggregate): NonNullable<ITicketSlaSnapshot["projection"]> {
    if (!aggregate.snapshot.projection) throw new Error("Ticket chưa được cấu hình SLA.");
    return aggregate.snapshot.projection;
  }

  private requirePendingPause(aggregate: ITicketSlaAggregate): ISlaPauseRecord {
    const pause = aggregate.snapshot.activePause;
    if (!pause || pause.status !== "PendingApproval") throw new Error("Ticket SLA không có yêu cầu tạm dừng đang chờ phê duyệt.");
    return pause;
  }

  private requireNotTerminal(status: SlaTicketWorkflowStatus): void {
    if (TERMINAL_STATUSES.indexOf(status) >= 0) throw new Error("Ticket đã kết thúc không thể thay đổi trạng thái điều khiển SLA.");
  }

  private requireAggregateOpen(aggregate: ITicketSlaAggregate): void {
    if (aggregate.snapshot.actuals.resolvedAt) throw new Error("SLA của Ticket đã được xử lý không thể thay đổi.");
  }

  private requireRole(actor: ISlaCommandActor, allowed: readonly ISlaCommandActor["role"][], action: string): void {
    if (allowed.indexOf(actor.role) < 0) throw new Error(`Bạn không có quyền ${action}.`);
  }

  private pauseReason(status: ISlaPauseRecord["ticketStatus"]): SlaPauseReason {
    if (status === "WaitingCustomer") return "PendingCustomer";
    if (status === "WaitingVendor") return "PendingVendor";
    return "PendingChange";
  }

  private deadlineChangeDetail(
    before: NonNullable<ITicketSlaSnapshot["projection"]>,
    after: NonNullable<ITicketSlaSnapshot["projection"]>,
  ): string {
    const targetNames = ["response", "onsite", "workaround", "resolution", "update"] as const;
    return JSON.stringify(targetNames.reduce<Record<string, { before: string; after: string }>>((result, target) => {
      const oldClock = before.clocks[target];
      const newClock = after.clocks[target];
      if (oldClock && newClock) {
        result[target] = { before: oldClock.dueAt.toISOString(), after: newClock.dueAt.toISOString() };
      }
      return result;
    }, {}));
  }

  private event(
    snapshot: ITicketSlaSnapshot,
    type: TicketSlaEventType,
    actor: ISlaCommandActor,
    occurredAt: Date,
    detail?: string,
    correlationKey?: string,
  ): ITicketSlaEvent {
    const revision = snapshot.projection?.policy.revisionLabel ||
      snapshot.projection?.policy.version ||
      0;
    return {
      eventKey: [
        snapshot.ticketId,
        type,
        correlationKey || snapshot.activePause?.requestKey || revision,
      ].join(":"),
      ticketSlaId: snapshot.id,
      ticketId: snapshot.ticketId,
      ticketCode: snapshot.ticketCode,
      projectId: snapshot.projectId,
      type,
      occurredAt,
      actor: actor.displayName,
      state: snapshot.state,
      detail,
    };
  }

  private append(
    aggregate: ITicketSlaAggregate,
    snapshot: ITicketSlaSnapshot,
    event: ITicketSlaEvent,
  ): ITicketSlaAggregate {
    if (aggregate.events.some((current) => current.eventKey === event.eventKey)) {
      return { snapshot, events: aggregate.events };
    }
    return {
      snapshot,
      events: [...aggregate.events, {
        ...event,
        previousValueJson: event.previousValueJson || this.auditSnapshot(aggregate.snapshot),
        newValueJson: event.newValueJson || this.auditEvent(event, snapshot),
      }],
    };
  }

  private auditEvent(event: ITicketSlaEvent, snapshot: ITicketSlaSnapshot): string {
    return JSON.stringify({
      event: {
        type: event.type,
        actor: event.actor,
        state: event.state,
        target: event.target,
        detail: event.detail,
      },
      snapshot: JSON.parse(this.auditSnapshot(snapshot)),
    });
  }

  private auditSnapshot(snapshot: ITicketSlaSnapshot): string {
    return JSON.stringify({
      state: snapshot.state,
      policyId: snapshot.projection?.policy.id,
      policyRevisionLabel: snapshot.projection?.policy.revisionLabel,
      policyVersion: snapshot.projection?.policy.version,
      pauseReason: snapshot.projection?.pauseReason || null,
      activePause: snapshot.activePause || null,
      pauseHistory: snapshot.pauseHistory,
      actuals: snapshot.actuals,
      lastRecalculation: snapshot.lastRecalculation,
      dueAt: Object.keys(snapshot.projection?.clocks || {}).reduce<Record<string, string>>((result, key) => {
        const clock = snapshot.projection?.clocks[key as keyof NonNullable<ITicketSlaSnapshot["projection"]>["clocks"]];
        if (clock) result[key] = clock.dueAt.toISOString();
        return result;
      }, {}),
    });
  }
}
