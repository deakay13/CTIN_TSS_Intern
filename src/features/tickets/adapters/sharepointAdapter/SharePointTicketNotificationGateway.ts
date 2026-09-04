import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { IEmailNotificationPayload } from "@core/services";
import {
  ENV_TSS_EMPLOYEES_LIST_TITLE,
  ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type {
  ITicketEmailTemplateRenderer,
  ITicketNotificationGateway,
} from "../../contracts/ITicketDependencyGateways";
import { renderStandardEmailHtml } from "@features/supportCore/email/standardEmailRenderer";
import SharePointTicketParticipantRepository from "./SharePointTicketParticipantRepository";
import { SharePointTicketTeamVisibilityGateway, type ITicketTeamRecipient } from "./SharePointTicketTeamVisibilityGateway";
import SharePointTicketStore from "./SharePointTicketStore";

interface INotificationLogRow { Id?: number; Status?: unknown; RetryCount?: unknown; }
interface ITssEmployeePhoneRow { Email?: unknown; Phone?: unknown; }
interface INotificationRecipient { email: string; displayName: string; role: string; }
interface IPreparedNotificationLog { id: number; status: string; retryCount: number; recipient: INotificationRecipient; }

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
    if (event.type !== "Assigned") {
      await this.writeLegacyPendingLog(event);
      return;
    }

    const ticket = await this.tickets.getById(event.ticketId);
    if (!ticket) throw new Error(`Ticket #${event.ticketId} was not found for notification.`);
    const recipients = await this.resolveAssignmentRecipients(ticket);
    if (recipients.length === 0) throw new Error(`Ticket #${event.ticketId} has no active assignment notification recipients.`);

    const logs: IPreparedNotificationLog[] = [];
    for (const recipient of recipients) {
      const key = `TKT:${ticket.id}:Assigned:${recipient.email}:${ticket.version || "unknown"}`;
      logs.push(await this.preparePendingLog(event, key, recipient));
    }
    const pendingLogs = logs.filter((log) => log.status !== "Sent");
    if (pendingLogs.length === 0) return;

    let rendered: Awaited<ReturnType<ITicketEmailTemplateRenderer["render"]>>;
    let assigneePhone: string | undefined;
    try {
      if (!this.renderer) throw new Error("Ticket email template renderer is not configured.");
      assigneePhone = await this.resolveAssigneePhone(ticket.primaryAssigneeId);
      rendered = await this.renderer.render({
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
          AssigneePhone: assigneePhone,
          IssueDescription: ticket.description,
          RootCause: ticket.rootCause,
          Workaround: ticket.workaround,
          Resolution: ticket.resolution,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await Promise.all(pendingLogs.map((log) => this.markFailed(log, message)));
      throw new Error(`Assignment email template failed: ${message}`);
    }

    const failures: string[] = [];
    for (const log of pendingLogs) {
      try {
        if (!this.sender) throw new Error("Ticket email sender is not configured.");
        const emailContent = renderStandardEmailHtml({
          brandName: "CTIN - TSS",
          headerTitle: "HỆ THỐNG QUẢN LÝ HỖ TRỢ KỸ THUẬT CTIN - TSS",
          title: "THÔNG BÁO PHÂN CÔNG PHIẾU HỖ TRỢ",
          greeting: `Kính gửi ${log.recipient.displayName || log.recipient.email},`,
          intro: `Phiếu yêu cầu hỗ trợ kỹ thuật #${ticket.ticketCode} đã được phân công xử lý với các thông tin chi tiết dưới đây:`,
          details: [
            { label: "Mã phiếu", value: ticket.ticketCode },
            { label: "Tiêu đề", value: ticket.subject },
            { label: "Trạng thái", value: ticket.status },
            { label: "Mức độ ưu tiên", value: ticket.severityCode || "Bình thường" },
            { label: "Người yêu cầu", value: `${ticket.requesterName || "Không xác định"}${ticket.requesterEmail ? ` (${ticket.requesterEmail})` : ""}` },
            { label: "Kỹ sư phân công", value: `${ticket.primaryAssigneeName || "Không xác định"}${ticket.primaryAssigneeId ? ` (${ticket.primaryAssigneeId})` : ""}` },
            ...(assigneePhone ? [{ label: "Điện thoại kỹ sư", value: assigneePhone }] : []),
            ...(ticket.customerSnapshot?.name ? [{ label: "Khách hàng", value: ticket.customerSnapshot.name }] : []),
            ...(ticket.projectSnapshot?.name ? [{ label: "Dự án", value: ticket.projectSnapshot.name }] : []),
            ...(ticket.description ? [{ label: "Mô tả sự cố", value: ticket.description }] : []),
          ],
          contentText: rendered.body,
          cta: ENV_TSS_TARGET_SITE_URL ? {
            label: "Xem chi tiết phiếu",
            url: `${ENV_TSS_TARGET_SITE_URL}?ticketId=${ticket.id}`,
          } : undefined,
        });

        const sent = await this.sender.sendEmail({
          receiver: { email: log.recipient.email, name: log.recipient.displayName },
          subject: rendered.subject,
          emailContent,
        });
        if (!sent) throw new Error("Power Automate returned an unsuccessful email result.");
        await this.updateLog(log.id, {
          Status: "Sent",
          SentAt: new Date().toISOString(),
          LastError: null,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await this.markFailed(log, message);
        failures.push(`${log.recipient.email}: ${message}`);
      }
    }
    if (failures.length) throw new Error(`Assignment email failed for ${failures.join("; ")}`);
  }

  private async resolveAssigneePhone(email?: string): Promise<string | undefined> {
    const normalizedEmail = this.text(email);
    if (!normalizedEmail) return undefined;
    try {
      const result = await this.getItems<ITssEmployeePhoneRow>(
        ENV_TSS_EMPLOYEES_LIST_TITLE,
        {
          select: ["Email", "Phone"],
          filter: `Email eq '${this.escape(normalizedEmail)}'`,
          top: 2,
        },
      );
      const match = result.items.find((item) =>
        this.text(item.Email)?.toLowerCase() === normalizedEmail.toLowerCase());
      return this.text(match?.Phone);
    } catch {
      return undefined;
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
    candidates.push(...participants
      .filter((item) => item.isActive && (item.role === "Assignee" || item.role === "Collaborator"))
      .map((item) => ({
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

  private async preparePendingLog(
    event: { ticketId: number; type: string; actorId: string },
    key: string,
    recipient: INotificationRecipient,
  ): Promise<IPreparedNotificationLog> {
    const listTitle = this.listTitle();
    const existing = await this.getAllItems<INotificationLogRow>(listTitle, {
      select: ["Id", "Status", "RetryCount"],
      filter: `IdempotencyKey eq '${this.escape(key)}'`,
      top: 2,
    });
    if (existing.length > 1) throw new Error(`Duplicate NotificationLog idempotency key '${key}'.`);
    if (existing[0]?.Id) {
      const status = this.text(existing[0].Status) || "Pending";
      const retryCount = this.nonNegativeInteger(existing[0].RetryCount);
      if (status !== "Sent") await this.updateLog(existing[0].Id, { Status: "Pending", LastError: null });
      return { id: existing[0].Id, status, retryCount, recipient };
    }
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
      RecipientsJson: JSON.stringify([recipient]),
    });
    if (!created.Id) throw new Error("NotificationLog did not return an item id.");
    return { id: created.Id, status: "Pending", retryCount: 0, recipient };
  }

  private async writeLegacyPendingLog(event: { ticketId: number; type: string; actorId: string }): Promise<void> {
    const key = `${event.ticketId}:${event.type}:${event.actorId}`;
    await this.preparePendingLog(event, key, { email: event.actorId, displayName: event.actorId, role: "Actor" });
  }

  private async markFailed(log: IPreparedNotificationLog, message: string): Promise<void> {
    await this.updateLog(log.id, { Status: "Failed", LastError: message, RetryCount: log.retryCount + 1 });
  }

  private async updateLog(id: number, payload: Record<string, unknown>): Promise<void> {
    await this.updateItem(this.listTitle(), id, payload);
  }

  private listTitle(): string {
    if (!ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE) throw new Error("TSS_NOTIFICATION_LOGS_LIST_TITLE is not configured.");
    return ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE;
  }

  private escape(value: string): string { return value.replace(/'/g, "''"); }

  private text(value: unknown): string | undefined {
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
  }

  private nonNegativeInteger(value: unknown): number {
    const parsed = typeof value === "number" ? value : Number(value);
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : 0;
  }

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
