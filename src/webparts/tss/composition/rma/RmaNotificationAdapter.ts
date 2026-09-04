import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import { PowerAutomateEmailService, type IEmailNotificationPayload } from "@core/services";
import { renderStandardEmailHtml } from "@features/supportCore/email/standardEmailRenderer";
import type {
  IRmaNotificationIntent,
  IRmaNotificationPort,
} from "@features/rma/contracts/IRmaIntegrationPorts";

interface IRmaEmailSender {
  sendEmail(payload: IEmailNotificationPayload): Promise<boolean>;
}

interface IRmaNotificationRow {
  Id?: number;
  Title?: unknown;
  TicketIdId?: unknown;
  IdempotencyKey?: unknown;
  Status?: unknown;
  RetryCount?: unknown;
  MaxRetries?: unknown;
  RecipientsJson?: unknown;
}

interface IRmaNotificationRecipient {
  readonly email: string;
  readonly displayName: string;
}

/** RMA email outbox backed by the shared NotificationLog list. */
export class RmaNotificationAdapter extends ListRepository implements IRmaNotificationPort {
  private readonly emailSender: IRmaEmailSender;

  public constructor(context: WebPartContext, sender?: IRmaEmailSender) {
    super(context, ENV_TSS_TARGET_SITE_URL);
    this.emailSender = sender || new PowerAutomateEmailService(context);
  }

  public async enqueue(input: IRmaNotificationIntent): Promise<{ id: number; created: boolean }> {
    const recipient = this.requiredRecipient(input.recipientEmails);
    const listTitle = this.notificationListTitle();
    const existing = await this.getItems<IRmaNotificationRow>(listTitle, {
      select: ["Id", "Status"],
      filter: `IdempotencyKey eq '${this.escapeFilter(input.idempotencyKey)}'`,
      top: 2,
    });
    if (existing.items.length > 1) {
      throw new Error(`Duplicate RMA NotificationLog idempotency key '${input.idempotencyKey}'.`);
    }
    const existingId = this.positiveInteger(existing.items[0]?.Id);
    if (existingId) return { id: existingId, created: false };

    const created = await this.addItem<IRmaNotificationRow>(listTitle, {
      Title: `RMA-${input.rmaCaseId}-${input.type}`,
      TicketIdId: input.ticketId,
      ProjectIdId: this.positiveInteger(input.variables.projectId),
      EntityKey: `RMA:${input.rmaCaseId}`,
      IdempotencyKey: input.idempotencyKey,
      SourceModule: "RMA",
      Channel: "Email",
      Status: "Pending",
      RetryCount: 0,
      MaxRetries: 3,
      RecipientsJson: JSON.stringify([recipient]),
    });
    const id = this.positiveInteger(created.Id);
    if (!id) throw new Error("RMA NotificationLog did not return an item id.");
    return { id, created: true };
  }

  public async dispatch(ids: readonly number[]): Promise<{ sent: number; failed: number }> {
    const uniqueIds = Array.from(new Set(ids.filter((id) => Number.isInteger(id) && id > 0)));
    let sent = 0;
    let failed = 0;
    for (const id of uniqueIds) {
      const row = await this.getItemById<IRmaNotificationRow>(this.notificationListTitle(), id, {
        select: [
          "Id", "Title", "TicketIdId", "IdempotencyKey", "Status",
          "RetryCount", "MaxRetries", "RecipientsJson",
        ],
      });
      if (!row || this.textValue(row.Status) === "Sent") continue;
      const recipient = this.parseRecipient(row.RecipientsJson);
      if (!recipient) {
        await this.markFailed(id, row, "RMA notification recipient is missing or invalid.");
        failed += 1;
        continue;
      }
      try {
        const ok = await this.emailSender.sendEmail({
          receiver: { email: recipient.email, name: recipient.displayName },
          subject: this.textValue(row.Title) || "Cập nhật RMA",
          emailContent: this.buildEmailContent(row, recipient),
          idempotencyKey: this.textValue(row.IdempotencyKey),
          notificationLogId: id,
          ticketId: this.positiveInteger(row.TicketIdId),
          action: "RMA",
          channel: "Email",
        });
        if (!ok) throw new Error("Power Automate returned an unsuccessful email result.");
        await this.updateItem(this.notificationListTitle(), id, {
          Status: "Sent",
          SentAt: new Date().toISOString(),
          LastError: null,
        });
        sent += 1;
      } catch (caught) {
        const message = caught instanceof Error ? caught.message : String(caught);
        await this.markFailed(id, row, message);
        failed += 1;
      }
    }
    return { sent, failed };
  }

  private async markFailed(id: number, row: IRmaNotificationRow, message: string): Promise<void> {
    const retryCount = this.nonNegativeInteger(row.RetryCount) + 1;
    const maxRetries = this.positiveInteger(row.MaxRetries) || 3;
    await this.updateItem(this.notificationListTitle(), id, {
      Status: retryCount >= maxRetries ? "DeadLetter" : "Failed",
      RetryCount: retryCount,
      NextAttemptAt: retryCount >= maxRetries
        ? null
        : new Date(Date.now() + 5 * 60 * 1000).toISOString(),
      LastError: message.slice(0, 300),
    });
  }

  private requiredRecipient(emails: readonly string[]): IRmaNotificationRecipient {
    const normalized = emails
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean);
    if (normalized.length !== 1) {
      throw new Error("Each RMA NotificationLog must contain exactly one recipient.");
    }
    return { email: normalized[0], displayName: normalized[0] };
  }

  private parseRecipient(value: unknown): IRmaNotificationRecipient | undefined {
    if (typeof value !== "string" || !value.trim()) return undefined;
    try {
      const parsed = JSON.parse(value) as unknown;
      if (!Array.isArray(parsed) || parsed.length !== 1) return undefined;
      const item = parsed[0] as Partial<IRmaNotificationRecipient>;
      const email = this.textValue(item.email)?.toLowerCase();
      if (!email) return undefined;
      return { email, displayName: this.textValue(item.displayName) || email };
    } catch (_caught) {
      return undefined;
    }
  }

  private buildEmailContent(
    row: IRmaNotificationRow,
    recipient: IRmaNotificationRecipient,
  ): string {
    const title = this.textValue(row.Title) || "Cập nhật RMA";
    const ticketId = this.positiveInteger(row.TicketIdId);

    return renderStandardEmailHtml({
      brandName: "CTIN - TSS",
      headerTitle: "HỆ THỐNG QUẢN LÝ HỖ TRỢ KỸ THUẬT CTIN - TSS",
      title: "THÔNG BÁO CẬP NHẬT TIẾN TRÌNH RMA",
      greeting: `Kính gửi ${recipient.displayName || recipient.email},`,
      intro: `Hệ thống TSS thông báo có cập nhật mới liên quan đến yêu cầu bảo hành/đổi trả thiết bị (RMA): ${title}.`,
      details: [
        { label: "Tiêu đề thông báo", value: title },
        {
          label: "Mã phiếu liên quan",
          value: ticketId ? `#${ticketId}` : "Không áp dụng",
        },
        {
          label: "Mã định danh (Entity)",
          value: this.textValue(row.IdempotencyKey) || "Không áp dụng",
        },
        {
          label: "Trạng thái",
          value: this.textValue(row.Status) || "Đang xử lý",
        },
        {
          label: "Hướng dẫn",
          value: "Vui lòng mở ứng dụng TSS để xem chi tiết tiến trình RMA và thực hiện các bước tiếp theo.",
        },
      ],
      cta: ENV_TSS_TARGET_SITE_URL ? {
        label: "Mở ứng dụng TSS",
        url: ticketId
          ? `${ENV_TSS_TARGET_SITE_URL}?ticketId=${ticketId}`
          : ENV_TSS_TARGET_SITE_URL,
      } : undefined,
    });
  }

  private notificationListTitle(): string {
    if (!ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE) {
      throw new Error("TSS_NOTIFICATION_LOGS_LIST_TITLE is not configured.");
    }
    return ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE;
  }

  private escapeFilter(value: string): string { return value.replace(/'/g, "''"); }

  private textValue(value: unknown): string | undefined {
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
  }

  private positiveInteger(value: unknown): number | undefined {
    const parsed = typeof value === "number" ? value : Number(value);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
  }

  private nonNegativeInteger(value: unknown): number {
    const parsed = typeof value === "number" ? value : Number(value);
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : 0;
  }
}

