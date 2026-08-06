import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import {
  REPORT_LISTS,
  REPORT_PAGE_SIZE,
  REPORT_PARTICIPANT_SCOPE_MAX_TICKET_IDS,
  REPORT_TICKET_PARTICIPANT_FIELDS,
} from "../config/reportSharePointSchema";

export interface IReportParticipantScopeRepository {
  loadActiveTicketIds(participantEmail: string, signal?: AbortSignal): Promise<readonly number[]>;
}

interface IParticipantRow {
  readonly TicketId?: { readonly Id?: unknown };
}

/**
 * Resolves Participating scope from the verified participant list. It pages
 * server-side and deliberately fails closed instead of producing an OData URL
 * with an unbounded number of ticket IDs.
 */
export class ReportParticipantScopeRepository
  extends ListRepository
  implements IReportParticipantScopeRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async loadActiveTicketIds(
    participantEmail: string,
    signal?: AbortSignal,
  ): Promise<readonly number[]> {
    const email = participantEmail.trim().toLowerCase();
    if (!email) throw new Error("REPORT_DATA_SCOPE_INVALID");
    const filter = `${REPORT_TICKET_PARTICIPANT_FIELDS.participantKey} eq '${email.replace(/'/g, "''")}' ` +
      `and ${REPORT_TICKET_PARTICIPANT_FIELDS.isActive} eq 1`;
    let page = await this.getItems<IParticipantRow>(REPORT_LISTS.ticketParticipants, {
      select: [`${REPORT_TICKET_PARTICIPANT_FIELDS.ticket}/Id`],
      expand: [REPORT_TICKET_PARTICIPANT_FIELDS.ticket],
      filter,
      orderBy: [{ field: "Id", ascending: true }],
      top: REPORT_PAGE_SIZE,
    }, signal);
    const ticketIds = new Set<number>();
    const visitedLinks = new Set<string>();
    while (true) {
      page.items.forEach((row) => {
        const id = row.TicketId?.Id;
        if (!Number.isInteger(id) || (id as number) <= 0) {
          throw new Error("REPORT_DATA_SCOPE_SCHEMA_INVALID");
        }
        ticketIds.add(id as number);
      });
      if (ticketIds.size > REPORT_PARTICIPANT_SCOPE_MAX_TICKET_IDS) {
        throw new Error("REPORT_DATA_SCOPE_PARTICIPANT_LIMIT");
      }
      if (!page.nextLink) break;
      if (visitedLinks.has(page.nextLink)) throw new Error("REPORT_DATA_SCOPE_CONTINUATION_INVALID");
      visitedLinks.add(page.nextLink);
      page = await this.getItemsByUrl<IParticipantRow>(page.nextLink, signal);
    }
    return Array.from(ticketIds).sort((left, right) => left - right);
  }
}

export default ReportParticipantScopeRepository;
