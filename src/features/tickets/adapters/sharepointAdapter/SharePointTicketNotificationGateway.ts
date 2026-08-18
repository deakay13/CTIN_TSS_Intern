import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { IEmailNotificationPayload } from "@core/services";
import { ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type {
  ITicketEmailTemplateRenderer,
  ITicketNotificationGateway,
} from "../../contracts/ITicketDependencyGateways";
import SharePointTicketParticipantRepository from "./SharePointTicketParticipantRepository";
import { SharePointTicketTeamVisibilityGateway, type ITicketTeamRecipient } from "./SharePointTicketTeamVisibilityGateway";
import SharePointTicketStore from "./SharePointTicketStore";

interface INotificationLogRow { Id?: number; }
interface INotificationRecipient { email: string; displayName: string; role: string; }

interface ITicketNotificationEmailSender {
  sendEmail(payload: IEmailNotificationPayload): Promise<boolean>;
}

/** SharePoint notification adapter. Assignment emails are delivered after commit and logged per recipient. */
export class SharePointTicketNotificationGateway extends ListRepository implements ITicketNotificationGateway {
  private readonly participants: SharePointTicketParticipantRepository;
  private readonly teams: SharePointTicketTeamVisibilityGateway;
  private readonly tickets: SharePointTicketStore;

  public constructor(
    context: WebPartContext,
    private readonly renderer?: ITicketEmailTemplateRenderer,
    private readonly sender?: ITicketNotificationEmailSender,
  ) {
    super(context, ENV_TSS_TARGET_SITE_URL);
    this.participants = new SharePointTicketParticipantRepository(context);
    this.teams = new SharePointTicketTeamVisibilityGateway(context);
    this.tickets = new SharePointTicketStore(context);
  }

  public async notify(event: { ticketId: number; type: string; actorId: string; templateType?: "Acknowledgement" | "Progress" | "Resolution" | "Closure" | "Escalation" }): Promise<void> {
    if (event.type !== "Assigned" || !this.renderer || !this.sender) {
      await this.writeLegacyPendingLog(event);
      return;
    }

    const ticket = await this.tickets.getById(event.ticketId);
    if (!ticket) throw new Error(`Ticket #${event.ticketId} was not found for notification.`);
    const recipients = await this.resolveAssignmentRecipients(ticket);
    if (recipients.length === 0) throw new Error(`Ticket #${event.ticketId} has no active assignment notification recipients.`);

    const rendered = await this.renderer.render({
      templateType: "Progress",
      customerKey: ticket.customerSnapshot?.code,
      projectKey: ticket.projectSnapshot?.code,
      ticketTypeKey: ticket.ticketType,
      severityCode: ticket.severityCode,
      statusKey: ticket.status,
      variables: {
        TicketNumber: ticket.ticketCode,
        Summary: ticket.subject,
        Status: ticket.status,
        SeverityCode: ticket.severityCode,
        RequesterName: ticket.requesterName,
        RequesterEmail: ticket.requesterEmail,
        AssigneeName: ticket.primaryAssigneeName,
        AssigneeEmail: ticket.primaryAssigneeId,
        IssueDescription: ticket.description,
        RootCause: ticket.rootCause,
        Workaround: ticket.workaround,
        Resolution: ticket.resolution,
      },
    });

    for (const recipient of recipients) {
      const key = `TKT:${ticket.id}:Assigned:${recipient.email}:${ticket.version || "unknown"}`;
      const logId = await this.createPendingLog(event, key, recipients);
      try {
        const sent = await this.sender.sendEmail({
          receiver: { email: recipient.email, name: recipient.displayName },
          subject: rendered.subject,
          emailContent: rendered.body,
        });
        if (!sent) throw new Error("Power Automate returned an unsuccessful email result.");
        await this.updateLog(logId, {
          Status: "Sent",
          SentAt: new Date().toISOString(),
          LastError: null,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await this.updateLog(logId, { Status: "Failed", LastError: message, RetryCount: 1 });
        throw new Error(`Assignment email failed for ${recipient.email}: ${message}`);
      }
    }
  }

  private async resolveAssignmentRecipients(ticket: Awaited<ReturnType<SharePointTicketStore["getById"]>>): Promise<readonly INotificationRecipient[]> {
    if (!ticket) return [];
    const candidates: INotificationRecipient[] = [];
    if (ticket.assignedTeamId) {
      const teamRecipients: readonly ITicketTeamRecipient[] = await this.teams.listActiveRecipients(ticket.assignedTeamId);
      candidates.push(...teamRecipients.map((recipient) => ({ ...recipient })));
    }
    const participants = await this.participants.list(ticket.id);
    candidates.push(...participants.filter((item) => item.isActive).map((item) => ({
      email: item.login,
      displayName: item.login,
      role: item.role,
    })));
    const seen = new Set<string>();
    return candidates.filter((candidate) => {
      const email = candidate.email.trim().toLowerCase();
      if (!email || seen.has(email)) return false;
      seen.add(email);
      candidate.email = email;
      return true;
    });
  }

  private async createPendingLog(
    event: { ticketId: number; type: string; actorId: string },
    key: string,
    recipients: readonly INotificationRecipient[],
  ): Promise<number> {
    const listTitle = this.listTitle();
    const existing = await this.getAllItems<INotificationLogRow>(listTitle, {
      select: ["Id"],
      filter: `IdempotencyKey eq '${this.escape(key)}'`,
      top: 2,
    });
    if (existing.length > 1) throw new Error(`Duplicate NotificationLog idempotency key '${key}'.`);
    if (existing[0]?.Id) return existing[0].Id;
    const created = await this.addItem<INotificationLogRow>(listTitle, {
      Title: `TKT-${event.ticketId}-${event.type}`,
      TicketIdId: event.ticketId,
      EntityKey: `TKT:${event.ticketId}`,
      IdempotencyKey: key,
      SourceModule: "TKT",
      Channel: "Email",
      Status: "Pending",
      ActionType: this.actionType(event.type),
      Target: this.target(event.type),
      RetryCount: 0,
      RecipientsJson: JSON.stringify(recipients),
    });
    if (!created.Id) throw new Error("NotificationLog did not return an item id.");
    return created.Id;
  }

  private async writeLegacyPendingLog(event: { ticketId: number; type: string; actorId: string }): Promise<void> {
    const key = `${event.ticketId}:${event.type}:${event.actorId}`;
    await this.createPendingLog(event, key, [{ email: event.actorId, displayName: event.actorId, role: "Actor" }]);
  }

  private async updateLog(id: number, payload: Record<string, unknown>): Promise<void> {
    await this.updateItem(this.listTitle(), id, payload);
  }

  private listTitle(): string {
    if (!ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE) throw new Error("TSS_NOTIFICATION_LOGS_LIST_TITLE is not configured.");
    return ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE;
  }

  private escape(value: string): string { return value.replace(/'/g, "''"); }

  private actionType(type: string): string | undefined {
    if (type === "Escalate" || type === "Escalated") return "EscalateL1";
    if (type === "SlaWarning" || type === "Warn") return "Warn";
    return undefined;
  }

  private target(type: string): string | undefined {
    const normalized = type.toLowerCase();
    if (normalized.includes("response")) return "response";
    if (normalized.includes("onsite")) return "onsite";
    if (normalized.includes("workaround")) return "workaround";
    if (normalized.includes("resolution")) return "resolution";
    return undefined;
  }
}
