import {
  canAccessTicketScope,
  canPerformSupportAction,
  type ISupportAccess,
} from "@features/supportAccess";
import type { IActorRef } from "@features/supportCore";
import {
  canTransitionTicketStatus,
  type ITicket,
  type ITicketEventRepository,
  type ITicketRepository,
} from "@features/tickets";

import type { IOnCallRotation, OnCallAssignmentRole } from "../models/IOnCallRotation";

export interface IOnCallCoverageRepository {
  findCoverage(region: ITicket["region"], occurredAt: Date): Promise<readonly IOnCallRotation[]>;
}

export interface IOnCallDispatchCommand {
  ticketId: number;
  actor: ISupportAccess;
  occurredAt: Date;
  unavailableEmails?: readonly string[];
}

export interface IOnCallDispatchResult {
  rotationId: number;
  role: OnCallAssignmentRole;
  assignee: IActorRef;
  ticket: ITicket;
}

export default class OnCallDispatchService {
  public constructor(
    private readonly coverage: IOnCallCoverageRepository,
    private readonly tickets: ITicketRepository,
    private readonly events: ITicketEventRepository,
  ) {}

  public async dispatch(command: IOnCallDispatchCommand): Promise<IOnCallDispatchResult> {
    const ticket = await this.getAuthorizedTicket(command.ticketId, command.actor);
    if (!canTransitionTicketStatus(ticket.status, "Assigned")) {
      throw new Error(`Ticket transition from ${ticket.status} to Assigned is not allowed.`);
    }
    const rotations = await this.coverage.findCoverage(ticket.region, command.occurredAt);
    const selection = this.selectAssignee(rotations, command.occurredAt, command.unavailableEmails || []);
    if (!selection) throw new Error("No on-call coverage is available for this ticket.");

    const updatedTicket = await this.tickets.update(ticket.id, {
      assigneeEmail: selection.assignee.email,
      status: "Assigned",
    });
    await this.events.append({
      ticketId: ticket.id,
      type: "Assigned",
      actor: command.actor,
      occurredAt: command.occurredAt,
      changes: {
        assigneeEmail: selection.assignee.email,
        onCallRotationId: selection.rotation.id,
        onCallRole: selection.role,
      },
    });

    return {
      rotationId: selection.rotation.id,
      role: selection.role,
      assignee: selection.assignee,
      ticket: updatedTicket,
    };
  }

  private async getAuthorizedTicket(ticketId: number, actor: ISupportAccess): Promise<ITicket> {
    if (!canPerformSupportAction(actor, "AssignTicket")) {
      throw new Error("Actor is not permitted to dispatch on-call coverage.");
    }
    const ticket = await this.tickets.getById(ticketId);
    if (!ticket) throw new Error(`Ticket #${ticketId} was not found.`);
    if (!canAccessTicketScope(actor, ticket.region, ticket.supportProjectId)) {
      throw new Error("Actor cannot access this ticket support project.");
    }
    return ticket;
  }

  private selectAssignee(
    rotations: readonly IOnCallRotation[],
    occurredAt: Date,
    unavailableEmails: readonly string[],
  ): { rotation: IOnCallRotation; role: OnCallAssignmentRole; assignee: IActorRef } | undefined {
    const unavailable = unavailableEmails.map((email) => email.toLowerCase());
    const activeRotations = rotations.filter(
      (rotation) => rotation.startsAt <= occurredAt && rotation.endsAt > occurredAt,
    );

    for (const rotation of activeRotations) {
      if (unavailable.indexOf(rotation.primary.email.toLowerCase()) < 0) {
        return { rotation, role: "Primary", assignee: rotation.primary };
      }
      if (rotation.backup && unavailable.indexOf(rotation.backup.email.toLowerCase()) < 0) {
        return { rotation, role: "Backup", assignee: rotation.backup };
      }
    }
    return undefined;
  }
}
