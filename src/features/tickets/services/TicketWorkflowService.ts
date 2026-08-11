import type {
  IActorRef,
  TicketEventType,
  TicketSeverity,
  TicketStatus,
} from "@features/supportCore";
import type { ISlaPolicy } from "@features/supportSla";
import type { SlaTicketResolutionFacade } from "@features/supportSla";
import {
  SLA_PAUSE_REASONS,
  type ISlaProjectionCalendar,
  type ITicketSla,
} from "@features/supportSla/models/ITicketSla";
import TicketSlaProjectionService from "@features/supportSla/services/TicketSlaProjectionService";

import type { ITicket } from "../models/ITicket";
import type { ITicketEvent } from "../models/ITicketEvent";
import type { ITicketEventRepository, ITicketRepository } from "../models/ITicketRepository";

/** Compatibility actor: identity only. Legacy support roles are never read. */
export interface ILegacyTicketActor extends IActorRef { readonly email: string; }

/**
 * A consumer that has not migrated its presentation model can inject this
 * bridge. The bridge must delegate to TicketCommandService/RBAC v2.
 */
export interface ILegacyTicketWorkflowDelegate {
  triage(command: ITriageTicketCommand): Promise<ITicket>;
  assign(command: IAssignTicketCommand): Promise<ITicket>;
  changeStatus(command: IChangeTicketStatusCommand): Promise<ITicket>;
  resolve(command: IResolveTicketCommand): Promise<ITicket>;
  close(command: ICloseTicketCommand): Promise<ITicket>;
}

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

export const getAllowedTicketTransitions = (
  status: TicketStatus,
): readonly TicketStatus[] => ALLOWED_STATUS_TRANSITIONS[status].slice();

export interface ITriageTicketCommand {
  ticketId: number;
  actor: ILegacyTicketActor;
  severityId: number;
  severity: TicketSeverity;
  supportProjectId: number;
  categoryId: number;
  slaPolicyId?: number;
  slaPolicy?: ISlaPolicy;
  slaCalendar?: ISlaProjectionCalendar;
  assetId?: number;
  occurredAt?: Date;
  priority?: number;
  ticketType?: string;
}

export interface IAssignTicketCommand {
  ticketId: number;
  actor: ILegacyTicketActor;
  assigneeEmail: string;
}

export interface IChangeTicketStatusCommand {
  ticketId: number;
  actor: ILegacyTicketActor;
  status: TicketStatus;
  occurredAt?: Date;
  slaCalendar?: ISlaProjectionCalendar;
}

export interface IResolveTicketCommand {
  ticketId: number;
  actor: ILegacyTicketActor;
  rootCause?: string;
  workaround?: string;
  resolution: string;
}

export interface ICloseTicketCommand {
  ticketId: number;
  actor: ILegacyTicketActor;
  rootCause: string;
  workaround: string;
  resolution: string;
}

/** @deprecated Inject a RBAC v2 delegate or migrate to TicketCommandService. */
export default class TicketWorkflowService {
  public constructor(
    private readonly tickets: ITicketRepository,
    private readonly events: ITicketEventRepository,
    private readonly slaProjection?: TicketSlaProjectionService,
    private readonly slaTicketFacade?: SlaTicketResolutionFacade,
    private readonly delegate?: ILegacyTicketWorkflowDelegate,
  ) {}

  public async triage(command: ITriageTicketCommand): Promise<ITicket> {
    if (this.delegate) return this.delegate.triage(command);
    if (!command.slaPolicyId) {
      throw new Error("Triage requires an SLA policy.");
    }
    if (!command.slaPolicy || !command.slaPolicy.isActive) {
      throw new Error("Triage requires a published SLA policy.");
    }
    if (
      !Number.isInteger(command.slaPolicy.severityId) ||
      (command.slaPolicy.severityId as number) <= 0
    ) {
      throw new Error("The selected SLA policy has no valid severity lookup.");
    }
    const ticket = await this.getAuthorizedTicket(command.ticketId, command.actor, "TriageTicket");
    this.ensureTransition(ticket.status, "Triaged");
    const sla = this.slaTicketFacade
      ? (await this.slaTicketFacade.resolveAndStart({
        ticketId: ticket.id,
        ticketCode: ticket.ticketNumber,
        projectId: command.supportProjectId,
        severityId: command.slaPolicy.severityId,
        priority: command.priority,
        ticketType: command.ticketType,
        openedAt: command.occurredAt || new Date(),
        actor: command.actor.email,
      })).snapshot.projection
      : this.projectSlaAtTriage(command);

    return this.mutate(ticket, command.actor, "Triaged", {
      status: "Triaged",
      // The published SLA owns severity. Never trust or create a separate
      // severity from the UI selection because that can break both lookups.
      severityId: command.slaPolicy.severityId,
      severity: command.slaPolicy.severity,
      supportProjectId: command.supportProjectId,
      categoryId: command.categoryId,
      slaPolicyId: command.slaPolicyId,
      assetId: command.assetId,
      sla,
    }, command.occurredAt);
  }

  public async assign(command: IAssignTicketCommand): Promise<ITicket> {
    if (this.delegate) return this.delegate.assign(command);
    const ticket = await this.getAuthorizedTicket(command.ticketId, command.actor, "AssignTicket");
    this.ensureTransition(ticket.status, "Assigned");

    return this.mutate(ticket, command.actor, "Assigned", {
      status: "Assigned",
      assigneeEmail: command.assigneeEmail,
    });
  }

  public async changeStatus(command: IChangeTicketStatusCommand): Promise<ITicket> {
    if (this.delegate) return this.delegate.changeStatus(command);
    const action = this.getRequiredAction(command.status);
    const ticket = await this.getAuthorizedTicket(command.ticketId, command.actor, action);
    this.ensureTransition(ticket.status, command.status);
    const sla = this.projectSlaForStatus(ticket, command.status, command.occurredAt || new Date(), command.slaCalendar);
    const changes: Partial<ITicket> = { status: command.status };
    if (sla) changes.sla = sla;

    const updated = await this.mutate(ticket, command.actor, "StatusChanged", changes, command.occurredAt);
    if (sla) {
      await this.appendEvent(ticket.id, command.actor, "SlaUpdated", { sla }, command.occurredAt);
    }
    return updated;
  }

  public async resolve(command: IResolveTicketCommand): Promise<ITicket> {
    if (this.delegate) return this.delegate.resolve(command);
    if (!command.resolution.trim()) {
      throw new Error("Resolution requires final resolution content.");
    }
    const ticket = await this.getAuthorizedTicket(command.ticketId, command.actor, "ResolveTicket");
    this.ensureTransition(ticket.status, "Resolved");

    return this.mutate(ticket, command.actor, "Resolved", {
      status: "Resolved",
      rootCause: command.rootCause?.trim(),
      workaround: command.workaround?.trim(),
      resolution: command.resolution.trim(),
    });
  }

  public async close(command: ICloseTicketCommand): Promise<ITicket> {
    if (this.delegate) return this.delegate.close(command);
    if (!command.rootCause.trim() || !command.workaround.trim() || !command.resolution.trim()) {
      throw new Error("Closure requires root cause, workaround and resolution.");
    }
    const ticket = await this.getAuthorizedTicket(command.ticketId, command.actor, "CloseTicket");
    this.ensureTransition(ticket.status, "Closed");

    return this.mutate(ticket, command.actor, "Closed", {
      status: "Closed",
      rootCause: command.rootCause.trim(),
      workaround: command.workaround.trim(),
      resolution: command.resolution.trim(),
    });
  }

  private async getAuthorizedTicket(
    ticketId: number,
    actor: ILegacyTicketActor,
    _action: string,
  ): Promise<ITicket> {
    if (!actor.email?.trim()) throw new Error("TKT_LEGACY_WORKFLOW_ACTOR_INVALID");
    throw new Error("TKT_LEGACY_WORKFLOW_RBAC_V2_DELEGATE_REQUIRED");
  }

  private ensureTransition(current: TicketStatus, target: TicketStatus): void {
    if (!canTransitionTicketStatus(current, target)) {
      throw new Error(`Ticket transition from ${current} to ${target} is not allowed.`);
    }
  }

  private getRequiredAction(status: TicketStatus): string {
    if (status === "Resolved") return "ResolveTicket";
    if (status === "Closed") return "CloseTicket";
    return "UpdateTicket";
  }

  private async mutate(
    currentTicket: ITicket,
    actor: IActorRef,
    type: TicketEventType,
    changes: Partial<ITicket>,
    occurredAt?: Date,
  ): Promise<ITicket> {
    const updatedTicket = await this.tickets.update(currentTicket.id, changes);
    await this.appendEvent(currentTicket.id, actor, type, changes, occurredAt);
    return updatedTicket;
  }

  private projectSlaAtTriage(command: ITriageTicketCommand): ITicketSla | undefined {
    if (!command.slaPolicy) return undefined;
    if (!command.slaCalendar || !this.slaProjection) {
      throw new Error("SLA projection service and calendar are required for the selected policy.");
    }
    if (command.slaPolicy.id !== command.slaPolicyId) {
      throw new Error("Selected SLA policy does not match the ticket policy identifier.");
    }
    return this.slaProjection.start(command.slaPolicy, command.occurredAt || new Date(), command.slaCalendar);
  }

  private projectSlaForStatus(
    ticket: ITicket,
    status: TicketStatus,
    occurredAt: Date,
    calendar?: ISlaProjectionCalendar,
  ): ITicketSla | undefined {
    if (!ticket.sla || !this.slaProjection) return undefined;
    if (SLA_PAUSE_REASONS.indexOf(status as typeof SLA_PAUSE_REASONS[number]) >= 0) {
      return this.slaProjection.pause(ticket.sla, status as typeof SLA_PAUSE_REASONS[number], occurredAt);
    }
    if (ticket.sla.pauseReason && status === "InProgress") {
      return this.slaProjection.resume(ticket.sla, occurredAt, calendar);
    }
    return undefined;
  }

  private async appendEvent(
    ticketId: number,
    actor: IActorRef,
    type: TicketEventType,
    changes: Readonly<Record<string, unknown>>,
    occurredAt?: Date,
  ): Promise<void> {
    await this.events.append({ ticketId, type, actor, occurredAt: occurredAt || new Date(), changes });
  }
}
