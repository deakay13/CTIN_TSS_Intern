import {
  canAccessTicketScope,
  canPerformSupportAction,
  type ISupportAccess,
  type SupportAction,
} from "@features/supportAccess";
import type {
  IActorRef,
  TicketEventType,
  TicketSeverity,
  TicketStatus,
} from "@features/supportCore";

import type { ITicket } from "../models/ITicket";
import type { ITicketEvent } from "../models/ITicketEvent";
import type { ITicketEventRepository, ITicketRepository } from "../models/ITicketRepository";

const ALLOWED_STATUS_TRANSITIONS: Record<TicketStatus, readonly TicketStatus[]> = {
  New: ["Triaged", "Cancelled"],
  Triaged: ["Assigned", "Cancelled"],
  Assigned: ["InProgress", "Cancelled"],
  InProgress: [
    "PendingCustomer",
    "PendingVendor",
    "PendingChange",
    "Resolved",
    "Cancelled",
  ],
  PendingCustomer: ["InProgress", "Cancelled"],
  PendingVendor: ["InProgress", "Cancelled"],
  PendingChange: ["InProgress", "Cancelled"],
  Resolved: ["Closed"],
  Closed: [],
  Cancelled: [],
};

export const canTransitionTicketStatus = (
  current: TicketStatus,
  target: TicketStatus,
): boolean => ALLOWED_STATUS_TRANSITIONS[current].indexOf(target) >= 0;

export interface ITriageTicketCommand {
  ticketId: number;
  actor: ISupportAccess;
  severity: TicketSeverity;
  supportProjectId: number;
  slaPolicyId?: number;
  assetId?: number;
}

export interface IAssignTicketCommand {
  ticketId: number;
  actor: ISupportAccess;
  assigneeEmail: string;
}

export interface IChangeTicketStatusCommand {
  ticketId: number;
  actor: ISupportAccess;
  status: TicketStatus;
}

export interface IResolveTicketCommand {
  ticketId: number;
  actor: ISupportAccess;
  resolutionSummary: string;
}

export interface ICloseTicketCommand {
  ticketId: number;
  actor: ISupportAccess;
  closureEvidence: string;
}

export default class TicketWorkflowService {
  public constructor(
    private readonly tickets: ITicketRepository,
    private readonly events: ITicketEventRepository,
  ) {}

  public async triage(command: ITriageTicketCommand): Promise<ITicket> {
    if (!command.slaPolicyId) {
      throw new Error("Triage requires an SLA policy.");
    }
    const ticket = await this.getAuthorizedTicket(command.ticketId, command.actor, "TriageTicket");
    this.ensureTransition(ticket.status, "Triaged");

    return this.mutate(ticket, command.actor, "Triaged", {
      status: "Triaged",
      severity: command.severity,
      supportProjectId: command.supportProjectId,
      slaPolicyId: command.slaPolicyId,
      assetId: command.assetId,
    });
  }

  public async assign(command: IAssignTicketCommand): Promise<ITicket> {
    const ticket = await this.getAuthorizedTicket(command.ticketId, command.actor, "AssignTicket");
    this.ensureTransition(ticket.status, "Assigned");

    return this.mutate(ticket, command.actor, "Assigned", {
      status: "Assigned",
      assigneeEmail: command.assigneeEmail,
    });
  }

  public async changeStatus(command: IChangeTicketStatusCommand): Promise<ITicket> {
    const action = this.getRequiredAction(command.status);
    const ticket = await this.getAuthorizedTicket(command.ticketId, command.actor, action);
    this.ensureTransition(ticket.status, command.status);

    return this.mutate(ticket, command.actor, "StatusChanged", { status: command.status });
  }

  public async resolve(command: IResolveTicketCommand): Promise<ITicket> {
    if (!command.resolutionSummary.trim()) {
      throw new Error("Resolution requires a resolution summary.");
    }
    const ticket = await this.getAuthorizedTicket(command.ticketId, command.actor, "ResolveTicket");
    this.ensureTransition(ticket.status, "Resolved");

    return this.mutate(ticket, command.actor, "Resolved", {
      status: "Resolved",
      resolutionSummary: command.resolutionSummary,
    });
  }

  public async close(command: ICloseTicketCommand): Promise<ITicket> {
    if (!command.closureEvidence.trim()) {
      throw new Error("Closure requires closure evidence.");
    }
    const ticket = await this.getAuthorizedTicket(command.ticketId, command.actor, "CloseTicket");
    this.ensureTransition(ticket.status, "Closed");

    return this.mutate(ticket, command.actor, "Closed", {
      status: "Closed",
      closureEvidence: command.closureEvidence,
    });
  }

  private async getAuthorizedTicket(
    ticketId: number,
    actor: ISupportAccess,
    action: SupportAction,
  ): Promise<ITicket> {
    if (!canPerformSupportAction(actor, action)) {
      throw new Error(`Actor is not permitted to ${action}.`);
    }
    const ticket = await this.tickets.getById(ticketId);
    if (!ticket) throw new Error(`Ticket #${ticketId} was not found.`);
    if (!canAccessTicketScope(actor, ticket.region, ticket.supportProjectId)) {
      throw new Error("Actor cannot access this ticket support project.");
    }
    return ticket;
  }

  private ensureTransition(current: TicketStatus, target: TicketStatus): void {
    if (!canTransitionTicketStatus(current, target)) {
      throw new Error(`Ticket transition from ${current} to ${target} is not allowed.`);
    }
  }

  private getRequiredAction(status: TicketStatus): SupportAction {
    if (status === "Resolved") return "ResolveTicket";
    if (status === "Closed") return "CloseTicket";
    return "UpdateTicket";
  }

  private async mutate(
    currentTicket: ITicket,
    actor: IActorRef,
    type: TicketEventType,
    changes: Partial<ITicket>,
  ): Promise<ITicket> {
    const updatedTicket = await this.tickets.update(currentTicket.id, changes);
    const event: ITicketEvent = {
      ticketId: currentTicket.id,
      type,
      actor,
      occurredAt: new Date(),
      changes,
    };
    await this.events.append(event);
    return updatedTicket;
  }
}
