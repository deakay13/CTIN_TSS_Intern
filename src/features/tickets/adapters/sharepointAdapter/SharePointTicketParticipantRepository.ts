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
      ParticipantId: participantId,
      Role: input.role,
      ParticipantKey: `${input.ticketId}:${participantId}:${input.role}`,
    });
  }
}
