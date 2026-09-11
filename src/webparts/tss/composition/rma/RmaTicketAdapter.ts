import type {
  ITicketActivityWriteResult,
  ITicketReadModel,
} from "@features/tickets/contracts/ITicketContracts";
import type {
  IRmaTicketActivityInput,
  IRmaTicketPort,
  IRmaTicketSnapshot,
} from "@features/rma/contracts/IRmaIntegrationPorts";
import type { IRmaCase, IRmaEvent } from "@features/rma/domain/RmaTypes";
import { formatRmaActivitySummary } from "@features/rma/domain/RmaActivitySummary";

interface IRmaTicketStore {
  getById(id: number): Promise<ITicketReadModel | undefined>;
  appendActivity(activity: {
    ticketId: number;
    type: string;
    actorId: string;
    occurredAt: Date;
    content?: string;
    linksJson?: string;
    idempotencyKey?: string;
    persistenceState?: "Pending" | "Completed";
  }): Promise<ITicketActivityWriteResult>;
}

export class RmaTicketAdapter implements IRmaTicketPort {
  private readonly appPageUrl: string;

  public constructor(
    private readonly store: IRmaTicketStore,
    appPageUrl: string,
  ) {
    const withoutHash = appPageUrl.split("#")[0];
    const parsed = new URL(withoutHash);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error("RMA app page URL must be absolute.");
    }
    this.appPageUrl = withoutHash;
  }

  public async getById(ticketId: number): Promise<IRmaTicketSnapshot | undefined> {
    const ticket = await this.store.getById(ticketId);
    if (!ticket) return undefined;
    return {
      id: ticket.id,
      code: ticket.ticketCode,
      ticketType: ticket.ticketType,
      status: ticket.status,
      waitingReason: ticket.waitingReason,
      customerId: ticket.customerId || ticket.customerSnapshot?.id || 0,
      customerCode: ticket.customerSnapshot?.code,
      projectId: ticket.projectId || ticket.projectSnapshot?.id || 0,
      projectCode: ticket.projectSnapshot?.code,
      deviceId: ticket.deviceId || ticket.deviceSnapshot?.id,
      serialNumber: ticket.serialNumber || ticket.deviceSnapshot?.serialNumber,
      assignedTeamKey: ticket.assignedTeamKey,
      regionKey: ticket.regionKey,
      createdByEmail: ticket.createdByEmail,
      primaryAssigneeEmail: ticket.primaryAssigneeId,
      primaryAssigneeName: ticket.primaryAssigneeName,
      participantEmails: (ticket.participants || [])
        .filter((participant) => participant.isActive)
        .map((participant) => participant.email),
      slaState: ticket.slaSnapshot?.state,
      slaDeadline: ticket.slaSnapshot?.resolutionDueAt?.toISOString(),
    };
  }

  public async appendActivity(input: IRmaTicketActivityInput): Promise<void> {
    await this.store.appendActivity({
      ticketId: input.ticketId,
      type: "Worklog",
      actorId: input.actorEmail,
      occurredAt: new Date(input.occurredAt),
      content: input.summary,
      linksJson: JSON.stringify([{
        url: `${this.appPageUrl}#/assets?section=rma&rmaId=${input.rmaCaseId}`,
        label: input.rmaCode,
      }]),
      idempotencyKey: input.idempotencyKey,
      persistenceState: "Completed",
    });
  }

  public async appendRmaActivity(input: { readonly rma: IRmaCase; readonly event: IRmaEvent }): Promise<void> {
    await this.appendActivity({
      ticketId: input.rma.ticketId,
      rmaCaseId: input.rma.id,
      rmaCode: input.rma.code,
      activityType: input.event.eventType,
      actorEmail: input.event.actorEmailSnapshot,
      actorDisplayName: input.event.actorDisplayNameSnapshot,
      occurredAt: input.event.occurredAt,
      summary: formatRmaActivitySummary({
        code: input.rma.code,
        eventType: input.event.eventType,
        status: input.event.statusAfter || input.rma.status,
      }),
      idempotencyKey: `RMA:${input.rma.id}:${input.event.operationKey}:TICKET`,
    });
  }
}
