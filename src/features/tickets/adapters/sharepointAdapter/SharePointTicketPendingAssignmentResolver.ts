import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

/** Prevents an incomplete assignment side effect from granting Participating access. */
export class SharePointTicketPendingAssignmentResolver extends ListRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async ticketIds(ids: readonly number[]): Promise<ReadonlySet<number>> {
    const distinct = Array.from(new Set(ids.filter((id) => Number.isInteger(id) && id > 0)));
    if (distinct.length === 0) return new Set<number>();
    const rows = await this.getAllItems<{ TicketIdId?: unknown }>(ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE, {
      select: ["TicketIdId"],
      filter: `(${distinct.map((id) => `TicketIdId eq ${id}`).join(" or ")}) and ActivityType eq 'Assign' and PersistenceState eq 'Pending'`,
      top: 200,
    });
    return new Set(rows
      .map((row) => Number(row.TicketIdId))
      .filter((id) => Number.isInteger(id) && id > 0));
  }
}
