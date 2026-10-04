import type { ITicketCommandMeta, ITicketCommandResult, ITicketReadModel } from "../contracts/ITicketContracts";
import type { ITicketNotificationGateway, ITicketSlaGateway } from "../contracts/ITicketDependencyGateways";
import { getTicketEmailTemplateType, type TicketNotificationEventType } from "./policies/ticketEmailTemplatePolicy";
import { ticketDiagnosticWarn } from "./ticketDiagnostics";

export interface ITicketPostCommitActivityWriter {
  (ticketId: number, type: string, command: ITicketCommandMeta, previous?: ITicketReadModel | string, next?: ITicketReadModel | string, content?: string): Promise<unknown>;
}

/** Runs non-transactional effects only after the Ticket mutation has committed. */
export class TicketPostCommitEffects {
  public constructor(
    private readonly sla: ITicketSlaGateway,
    private readonly notifications: ITicketNotificationGateway,
    private readonly appendActivity: ITicketPostCommitActivityWriter,
  ) {}

  public notify(ticketId: number, eventType: TicketNotificationEventType, actorId: string, detail?: string, portalAction?: string): Promise<void> {
    return this.notifications.notify({ ticketId, type: eventType, actorId, detail, portalAction, templateType: getTicketEmailTemplateType(eventType) });
  }

  public async completeTransition(
    command: ITicketCommandMeta & { ticketId: number }, current: ITicketReadModel, updated: ITicketReadModel,
    activityType: string, notificationType: TicketNotificationEventType, activityContent: string | undefined, milestone: string,
  ): Promise<ITicketCommandResult<ITicketReadModel>> {
    const failedSideEffects: string[] = [];
    try { await this.sla.signalMilestone(updated.id, milestone, command.occurredAt); } catch (_error) {
      failedSideEffects.push("SLA");
      ticketDiagnosticWarn("[TKT_POST_COMMIT_SLA_FAILED]", JSON.stringify({ ticketId: updated.id, correlationId: command.correlationId, milestone }));
    }
    try { await this.appendActivity(updated.id, activityType, command, current, updated, activityContent); } catch (_error) {
      failedSideEffects.push("activity");
      ticketDiagnosticWarn("[TKT_POST_COMMIT_ACTIVITY_FAILED]", JSON.stringify({ ticketId: updated.id, correlationId: command.correlationId, activityType }));
    }
    try { await this.notify(updated.id, notificationType, command.actor.userId); } catch (_error) {
      failedSideEffects.push("notification");
      ticketDiagnosticWarn("[TKT_POST_COMMIT_NOTIFICATION_FAILED]", JSON.stringify({ ticketId: updated.id, correlationId: command.correlationId, notificationType }));
    }
    if (failedSideEffects.length === 0) return { ok: true, value: updated };
    return { ok: true, value: updated, code: "CompletedWithWarnings", warning: `Ticket ${updated.ticketCode} đã được cập nhật thành công, nhưng chưa hoàn tất: ${failedSideEffects.join(", ")}. Cần hậu kiểm side effect.` };
  }
}
