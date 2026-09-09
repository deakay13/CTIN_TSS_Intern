import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { ENV_TSS_CUSTOMERS_LIST_TITLE, ENV_TSS_DEVICES_LIST_TITLE, ENV_TSS_PROJECTS_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import type { ITicketActor, ITicketQueryService, ITicketReadModel } from "@features/tickets/contracts/ITicketContracts";
import type { ITicketCommunicationTicketPort } from "@features/ticketCommunication/contracts/TicketCommunicationPorts";
import type { ITicketCommunicationTicketSnapshot } from "@features/ticketCommunication/contracts/TicketCommunicationContracts";

interface ITicketCommunicationStore {
  appendActivity(input: {
    ticketId: number; type: string; actorId: string; occurredAt: Date; content?: string;
    linksJson?: string; idempotencyKey?: string; persistenceState?: "Pending" | "Completed";
  }): Promise<unknown>;
}

interface IVendorLookupRow {
  readonly VendorId?: { readonly Id?: unknown };
  readonly VendorIdId?: unknown;
}

export class TicketCommunicationTicketAdapter extends ListRepository implements ITicketCommunicationTicketPort {
  public constructor(
    context: WebPartContext,
    private readonly store: ITicketCommunicationStore,
    private readonly appPageUrl: string,
    private readonly ticketQueries: ITicketQueryService,
    private readonly actor: ITicketActor,
  ) { super(context, ENV_TSS_TARGET_SITE_URL); }

  public async getTicket(ticketId: number, actorEmail: string): Promise<ITicketCommunicationTicketSnapshot | undefined> {
    if (actorEmail.trim().toLowerCase() !== this.actor.email.trim().toLowerCase()) return undefined;
    const ticket = await this.ticketQueries.getDetail(ticketId, this.actor);
    if (!ticket) return undefined;
    const customerId = ticket.customerId || ticket.customerSnapshot?.id;
    const [vendorId, regionKey] = await Promise.all([
      this.resolveVendorId(ticket),
      customerId ? this.resolveRegionKey(customerId) : Promise.resolve(ticket.regionKey),
    ]);
    const requesterDomain = ticket.requesterEmail?.split("@")[1]?.trim().toLowerCase();
    return {
      ticketId: ticket.id,
      ticketCode: ticket.ticketCode,
      requesterName: ticket.requesterName,
      requesterEmail: ticket.requesterEmail,
      customerId,
      customerKey: ticket.customerSnapshot?.code,
      customerDomains: requesterDomain ? [requesterDomain] : [],
      projectId: ticket.projectId || ticket.projectSnapshot?.id,
      projectKey: ticket.projectSnapshot?.code,
      deviceId: ticket.deviceId || ticket.deviceSnapshot?.id,
      vendorId,
      regionKey,
      assignedTeamKey: ticket.assignedTeamKey,
      ownerEmail: ticket.primaryAssigneeId,
      participantEmails: (ticket.participants || []).filter((item) => item.isActive).map((item) => item.email),
    };
  }

  /** Mirrors TicketScopeResourceResolver.regionForCustomer: RBAC data scope needs the live catalog value, not a stale ticket-level snapshot. */
  private async resolveRegionKey(customerId: number): Promise<string | undefined> {
    const rows = await this.getAllItems<{ Region?: unknown }>(ENV_TSS_CUSTOMERS_LIST_TITLE, {
      select: ["Id", "Region"], filter: `Id eq ${customerId}`, top: 1,
    });
    const region = rows[0]?.Region;
    return typeof region === "string" && region.trim() ? region.trim() : undefined;
  }

  public async appendCommunicationActivity(input: {
    readonly ticketId: number; readonly actorEmail: string; readonly occurredAt: string; readonly summary: string;
    readonly threadKey: string; readonly messageKey: string; readonly idempotencyKey: string;
  }): Promise<void> {
    const route = `${this.appPageUrl.split("#")[0]}#/tickets/${input.ticketId}?communicationThread=${encodeURIComponent(input.threadKey)}`;
    await this.store.appendActivity({
      ticketId: input.ticketId,
      type: "Communication",
      actorId: input.actorEmail,
      occurredAt: new Date(input.occurredAt),
      content: input.summary,
      linksJson: JSON.stringify([{ url: route, label: input.messageKey }]),
      idempotencyKey: input.idempotencyKey,
      persistenceState: "Completed",
    });
  }

  private async resolveVendorId(ticket: ITicketReadModel): Promise<number | undefined> {
    const deviceId = ticket.deviceId || ticket.deviceSnapshot?.id;
    if (deviceId) {
      const device = await this.getItemById<IVendorLookupRow>(ENV_TSS_DEVICES_LIST_TITLE, deviceId, {
        select: ["Id", "VendorId/Id"], expand: ["VendorId"],
      });
      const vendorId = Number(device?.VendorId?.Id ?? device?.VendorIdId);
      if (Number.isInteger(vendorId) && vendorId > 0) return vendorId;
    }
    const projectId = ticket.projectId || ticket.projectSnapshot?.id;
    if (projectId) {
      const project = await this.getItemById<IVendorLookupRow>(ENV_TSS_PROJECTS_LIST_TITLE, projectId, {
        select: ["Id", "VendorId/Id"], expand: ["VendorId"],
      });
      const vendorId = Number(project?.VendorId?.Id ?? project?.VendorIdId);
      if (Number.isInteger(vendorId) && vendorId > 0) return vendorId;
    }
    return undefined;
  }
}
