import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_TARGET_SITE_URL, ENV_TSS_TICKET_PARTICIPANTS_LIST_TITLE } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

export type TicketParticipantRole = "Assignee" | "Collaborator" | "Approver";

/** TKT-owned participant persistence; no hard delete to preserve assignment audit. */
export default class SharePointTicketParticipantRepository extends ListRepository {
  public constructor(context: WebPartContext) { super(context, ENV_TSS_TARGET_SITE_URL); }

  public async add(input: { ticketId: number; participantLogin: string; role: TicketParticipantRole }): Promise<void> {
    if (!ENV_TSS_TICKET_PARTICIPANTS_LIST_TITLE) throw new Error("TSS_TICKET_PARTICIPANTS_LIST_TITLE is not configured.");
    const participantId = await this.ensureUser(input.participantLogin);
    await this.addItem(ENV_TSS_TICKET_PARTICIPANTS_LIST_TITLE, {
      TicketId: input.ticketId,
      Participant: participantId,
      ParticipantId: participantId,
      Role: input.role,
      ParticipantKey: `${input.ticketId}:${participantId}:${input.role}`,
    });
  }

  public async assignPrimary(ticketId: number, participantLogin: string): Promise<void> {
    const listTitle = this.listTitle();
    const current = await this.getItems<{ Id?: number; Participant?: { EMail?: string } }>(listTitle, {
      select: ["Id", "Participant/EMail"],
      expand: ["Participant"],
      filter: `TicketIdId eq ${ticketId} and Role eq 'Assignee' and IsActive eq 1`,
      top: 200,
    });
    const normalized = participantLogin.trim().toLowerCase();
    const active = current.items.find((item) => item.Participant?.EMail?.toLowerCase() === normalized);
    if (active) return;
    await Promise.all(current.items.filter((item) => item.Id).map((item) => this.updateItem(listTitle, item.Id as number, { IsActive: false })));
    const participantId = await this.ensureUser(participantLogin);
    await this.addItem(listTitle, {
      TicketId: ticketId,
      Participant: participantId,
      ParticipantId: participantId,
      Role: "Assignee",
      IsActive: true,
      ParticipantKey: `${ticketId}:${participantId}:Assignee`,
    });
  }

  public async getPrimary(ticketId: number): Promise<string | undefined> {
    const items = await this.getItems<{ Participant?: { EMail?: string } }>(this.listTitle(), {
      select: ["Participant/EMail"], expand: ["Participant"],
      filter: `TicketIdId eq ${ticketId} and Role eq 'Assignee' and IsActive eq 1`, top: 2,
    });
    if (items.items.length > 1) throw new Error(`Ticket #${ticketId} has more than one active primary assignee.`);
    return items.items[0]?.Participant?.EMail;
  }

  private listTitle(): string {
    if (!ENV_TSS_TICKET_PARTICIPANTS_LIST_TITLE) throw new Error("TSS_TICKET_PARTICIPANTS_LIST_TITLE is not configured.");
    return ENV_TSS_TICKET_PARTICIPANTS_LIST_TITLE;
  }
}
