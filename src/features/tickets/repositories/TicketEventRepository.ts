import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import { TICKET_EVENT_FIELDS } from "../config/ticketSharePointSchema";
import type { ITicketEvent } from "../models/ITicketEvent";
import type { ITicketEventRepository } from "../models/ITicketRepository";

export default class TicketEventRepository
  extends ListRepository
  implements ITicketEventRepository
{
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async append(event: ITicketEvent): Promise<void> {
    await this.addItem(this.getConfiguredListTitle(), {
      [TICKET_EVENT_FIELDS.ticketId]: event.ticketId,
      [TICKET_EVENT_FIELDS.type]: event.type,
      [TICKET_EVENT_FIELDS.occurredAt]: event.occurredAt.toISOString(),
      [TICKET_EVENT_FIELDS.actorEmail]: event.actor.email,
      [TICKET_EVENT_FIELDS.newValueJson]: JSON.stringify(event.changes),
    });
  }

  private getConfiguredListTitle(): string {
    if (!ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE) {
      throw new Error("TSS_TICKET_ACTIVITIES_LIST_TITLE is not configured.");
    }
    return ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE;
  }
}
