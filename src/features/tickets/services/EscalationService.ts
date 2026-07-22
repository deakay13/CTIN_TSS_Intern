import {
  canAccessTicketScope,
  canPerformSupportAction,
  type ISupportAccess,
} from "@features/supportAccess";
import type { IActorRef } from "@features/supportCore";

import type { ITicket } from "../models/ITicket";
import type { ITicketEventRepository, ITicketRepository } from "../models/ITicketRepository";
import {
  createEscalationNotificationIntent,
  type ITicketNotificationIntent,
} from "../templates/ticketEmailTemplates";

export const ESCALATION_LEVELS = ["L2", "L3", "Leadership"] as const;
export type EscalationLevel = (typeof ESCALATION_LEVELS)[number];

export interface IEscalationRoute {
  level: EscalationLevel;
  recipient: IActorRef;
}

export interface ITicketEscalation {
  ticketId: number;
  level: EscalationLevel;
  reason: string;
  recipient: IActorRef;
  occurredAt: Date;
}

export interface IEscalationRepository {
  getActiveLevels(ticketId: number): Promise<readonly string[]>;
  resolveRoute(level: EscalationLevel): Promise<IEscalationRoute | undefined>;
  create(escalation: ITicketEscalation): Promise<ITicketEscalation>;
}

export interface IEscalateTicketCommand {
  ticketId: number;
  actor: ISupportAccess;
  reason: string;
}

export interface IEscalationResult extends ITicketEscalation {
  notification: ITicketNotificationIntent;
}

export default class EscalationService {
  public constructor(
    private readonly tickets: ITicketRepository,
    private readonly events: ITicketEventRepository,
    private readonly escalations: IEscalationRepository,
  ) {}

  public async escalate(command: IEscalateTicketCommand): Promise<IEscalationResult> {
    if (!command.reason.trim()) {
      throw new Error("Escalation requires a reason.");
    }
    const ticket = await this.getAuthorizedTicket(command.ticketId, command.actor);
    const level = this.getNextLevel(await this.escalations.getActiveLevels(ticket.id));
    const route = await this.escalations.resolveRoute(level);
    if (!route) {
      throw new Error(`Escalation route for ${level} is not configured.`);
    }

    const escalation: ITicketEscalation = {
      ticketId: ticket.id,
      level,
      reason: command.reason,
      recipient: route.recipient,
      occurredAt: new Date(),
    };
    const created = await this.escalations.create(escalation);
    await this.events.append({
      ticketId: ticket.id,
      type: "Escalated",
      actor: command.actor,
      occurredAt: created.occurredAt,
      changes: { level: created.level, reason: created.reason },
    });

    return {
      ...created,
      notification: createEscalationNotificationIntent({
        ticket,
        level: created.level,
        reason: created.reason,
        recipient: created.recipient,
      }),
    };
  }

  private async getAuthorizedTicket(
    ticketId: number,
    actor: ISupportAccess,
  ): Promise<ITicket> {
    if (!canPerformSupportAction(actor, "EscalateTicket")) {
      throw new Error("Actor is not permitted to escalate tickets.");
    }
    const ticket = await this.tickets.getById(ticketId);
    if (!ticket) throw new Error(`Ticket #${ticketId} was not found.`);
    if (!canAccessTicketScope(actor, ticket.region, ticket.supportProjectId)) {
      throw new Error("Actor cannot access this ticket support project.");
    }
    return ticket;
  }

  private getNextLevel(activeLevels: readonly string[]): EscalationLevel {
    const highestActiveIndex = activeLevels.reduce(
      (highest, level) => Math.max(highest, ESCALATION_LEVELS.indexOf(level as EscalationLevel)),
      -1,
    );
    const nextLevel = ESCALATION_LEVELS[highestActiveIndex + 1];
    if (!nextLevel) throw new Error("Ticket is already escalated to the highest level.");
    return nextLevel;
  }
}
