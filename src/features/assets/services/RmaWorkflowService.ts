import {
  canAccessTicketScope,
  canPerformSupportAction,
  type ISupportAccess,
} from "@features/supportAccess";
import type { ITicket, ITicketEventRepository, ITicketRepository } from "@features/tickets";

import type { AssetRmaStatus, IAssetRmaCase } from "../models/IAssetRmaCase";

const RMA_TRANSITIONS: Record<AssetRmaStatus, readonly AssetRmaStatus[]> = {
  Opened: ["VendorAuthorized", "Cancelled"],
  VendorAuthorized: ["ReplacementReceived", "Cancelled"],
  ReplacementReceived: ["Closed"],
  Closed: [],
  Cancelled: [],
};

export interface IAssetRmaRepository {
  getById(id: number): Promise<IAssetRmaCase | undefined>;
  create(input: Omit<IAssetRmaCase, "id">): Promise<IAssetRmaCase>;
  update(id: number, changes: Partial<IAssetRmaCase>): Promise<IAssetRmaCase>;
}

export interface IOpenRmaCaseCommand {
  ticketId: number;
  assetId: number;
  originalSerialNumber: string;
  actor: ISupportAccess;
  openedAt: Date;
  vendorCaseReference?: string;
}

export interface ITransitionRmaCaseCommand {
  rmaCaseId: number;
  actor: ISupportAccess;
  status: AssetRmaStatus;
  replacementSerialNumber?: string;
}

export { type AssetRmaStatus, type IAssetRmaCase } from "../models/IAssetRmaCase";

export default class RmaWorkflowService {
  public constructor(
    private readonly rmaCases: IAssetRmaRepository,
    private readonly tickets: ITicketRepository,
    private readonly events: ITicketEventRepository,
  ) {}

  public async open(command: IOpenRmaCaseCommand): Promise<IAssetRmaCase> {
    if (!command.originalSerialNumber.trim()) {
      throw new Error("Opening an RMA case requires the original serial number.");
    }
    const ticket = await this.getAuthorizedTicket(command.ticketId, command.actor);
    const rmaCase = await this.rmaCases.create({
      ticketId: ticket.id,
      assetId: command.assetId,
      originalSerialNumber: command.originalSerialNumber,
      vendorCaseReference: command.vendorCaseReference,
      status: "Opened",
      openedAt: command.openedAt,
    });
    await this.appendEvent(ticket, command.actor, rmaCase, { status: rmaCase.status });
    return rmaCase;
  }

  public async transition(command: ITransitionRmaCaseCommand): Promise<IAssetRmaCase> {
    const current = await this.rmaCases.getById(command.rmaCaseId);
    if (!current) throw new Error(`RMA case #${command.rmaCaseId} was not found.`);
    const ticket = await this.getAuthorizedTicket(current.ticketId, command.actor);
    this.ensureTransition(current.status, command.status);
    this.ensureReplacementSerial(command);

    const changes: Partial<IAssetRmaCase> = { status: command.status };
    if (command.status === "ReplacementReceived") {
      changes.replacementSerialNumber = command.replacementSerialNumber;
    }
    const updated = await this.rmaCases.update(current.id, changes);
    await this.appendEvent(ticket, command.actor, updated, changes);
    return updated;
  }

  private async getAuthorizedTicket(ticketId: number, actor: ISupportAccess): Promise<ITicket> {
    if (!canPerformSupportAction(actor, "UpdateTicket")) {
      throw new Error("Actor is not permitted to manage RMA cases.");
    }
    const ticket = await this.tickets.getById(ticketId);
    if (!ticket) throw new Error(`Ticket #${ticketId} was not found.`);
    if (!canAccessTicketScope(actor, ticket.region, ticket.supportProjectId)) {
      throw new Error("Actor cannot access this ticket support project.");
    }
    return ticket;
  }

  private ensureTransition(current: AssetRmaStatus, target: AssetRmaStatus): void {
    if (RMA_TRANSITIONS[current].indexOf(target) < 0) {
      throw new Error(`RMA transition from ${current} to ${target} is not allowed.`);
    }
  }

  private ensureReplacementSerial(command: ITransitionRmaCaseCommand): void {
    if (command.status === "ReplacementReceived" && !command.replacementSerialNumber?.trim()) {
      throw new Error("Replacement receipt requires the replacement serial number.");
    }
  }

  private async appendEvent(
    ticket: ITicket,
    actor: ISupportAccess,
    rmaCase: IAssetRmaCase,
    changes: Partial<IAssetRmaCase>,
  ): Promise<void> {
    await this.events.append({
      ticketId: ticket.id,
      type: "RmaUpdated",
      actor,
      occurredAt: new Date(),
      changes: { rmaCaseId: rmaCase.id, ...changes },
    });
  }
}
