import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type { ITicketNotificationGateway } from "../../contracts/ITicketDependencyGateways";

interface INotificationLogRow { Id?: number; }

export class SharePointTicketNotificationGateway extends ListRepository implements ITicketNotificationGateway {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async notify(event: { ticketId: number; type: string; actorId: string }): Promise<void> {
    const listTitle = ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE;
    if (!listTitle) throw new Error("TSS_NOTIFICATION_LOGS_LIST_TITLE is not configured.");
    const actionType = this.actionType(event.type);
    const target = this.target(event.type);
    const key = `${event.ticketId}:${event.type}:${event.actorId}`;
    const existing = await this.getAllItems<INotificationLogRow>(listTitle, { select: ["Id"], filter: `IdempotencyKey eq '${key.replace(/'/g, "''")}'`, top: 2 });
    if (existing.length > 1) throw new Error(`Duplicate NotificationLog idempotency key '${key}'.`);
    if (existing.length) return;
    await this.addItem(listTitle, {
      Title: `TKT-${event.ticketId}-${event.type}`,
      TicketIdId: event.ticketId,
      EntityKey: `TKT:${event.ticketId}`,
      IdempotencyKey: key,
      SourceModule: "TKT",
      Channel: "Email",
      Status: "Pending",
      ActionType: actionType,
      Target: target,
      RecipientsJson: JSON.stringify({ actorId: event.actorId }),
    });
  }

  private actionType(type: string): string | undefined {
    if (type === "Escalate" || type === "Escalated") return "EscalateL1";
    if (type === "SlaWarning" || type === "Warn") return "Warn";
    return undefined;
  }

  private target(type: string): string | undefined {
    if (type.toLowerCase().includes("response")) return "response";
    if (type.toLowerCase().includes("onsite")) return "onsite";
    if (type.toLowerCase().includes("workaround")) return "workaround";
    if (type.toLowerCase().includes("resolution")) return "resolution";
    return undefined;
  }
}
