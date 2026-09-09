import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_CUSTOMERS_LIST_TITLE,
  ENV_TSS_DEVICES_LIST_TITLE,
  ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE,
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_RMA_CASES_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
  ENV_TEAMS_APP_ID_TSS,
  ENV_WEBPART_ID,
} from "@config/EnvConfig";
import { generateDeepLinkWithParams } from "@core/helper/teamsDeepLinkHelper";
import ListRepository from "@core/repositories/ListRepository";
import { PowerAutomateEmailService, type IEmailNotificationPayload } from "@core/services";
import { renderStandardEmailHtml } from "@features/supportCore/email/standardEmailRenderer";
import { RMA_CASE_EXPAND, RMA_CASE_SELECT } from "@features/rma/repositories/sharepoint/RmaSharePointFields";
import type {
  IRmaNotificationIntent,
  IRmaNotificationPort,
} from "@features/rma/contracts/IRmaIntegrationPorts";

const RMA_STATUS_LABELS: Readonly<Record<string, string>> = {
  Draft: "Đang tạo",
  SubmittedToVendor: "Đã gửi hãng",
  VendorProcessing: "Hãng đang xử lý",
  GoodDeviceReceived: "Đã nhận thiết bị tốt",
  InstalledAndVerified: "Đã lắp đặt/kiểm tra",
  DefectiveDeviceReceived: "Đã nhận thiết bị lỗi",
  Closed: "Hoàn tất",
  VendorRejected: "Hãng từ chối",
  Cancelled: "CTIN hủy",
};

const RMA_OUTCOME_LABELS: Readonly<Record<string, string>> = {
  Pending: "Chưa xác định",
  Repair: "Sửa chữa",
  Replacement: "Thay thế",
};

const RMA_EVENT_LABELS: Readonly<Record<string, string>> = {
  Created: "Đã tạo hồ sơ",
  Updated: "Đã cập nhật hồ sơ",
  OwnerChanged: "Đã thay đổi người phụ trách",
  SubmittedToVendor: "Đã gửi hãng",
  VendorProcessingStarted: "Hãng bắt đầu xử lý",
  GoodDeviceReceived: "Đã nhận thiết bị tốt",
  ReplacementFinalized: "Đã hoàn tất thay thế",
  InstallationVerified: "Đã lắp đặt và xác minh",
  DefectiveDeviceReceived: "Đã nhận thiết bị lỗi",
  DefectiveDeviceReturned: "Đã trả thiết bị lỗi",
  Closed: "Đã hoàn tất RMA",
  VendorRejected: "Hãng từ chối",
  Cancelled: "Đã hủy RMA",
  Reopened: "Đã mở lại RMA",
  Correction: "Đã hiệu chỉnh",
  OperationFailed: "Thao tác thất bại",
};

type SharePointRow = Record<string, unknown>;

interface IRmaEmailSender {
  sendEmail(payload: IEmailNotificationPayload): Promise<boolean>;
}

interface IRmaNotificationRow {
  Id?: number;
  Title?: unknown;
  TicketIdId?: unknown;
  EntityKey?: unknown;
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

interface IRmaEmailContext {
  readonly code: string;
  readonly ticketCode?: string;
  readonly customerName?: string;
  readonly projectName?: string;
  readonly oldDeviceName?: string;
  readonly newDeviceName?: string;
  readonly oldSerial?: string;
  readonly newSerial?: string;
  readonly ownerName?: string;
  readonly vendorName?: string;
  readonly vendorSrNumber?: string;
  readonly vendorRmaNumber?: string;
  readonly status?: string;
  readonly outcome?: string;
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
      // Title is user-facing in the email subject. Keep the durable entity key
      // below for resolving the current RMA snapshot during a later retry.
      Title: this.notificationTitle(input.variables.rmaCode, input.rmaCaseId, input.type),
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
          "Id", "Title", "TicketIdId", "EntityKey", "IdempotencyKey", "Status",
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
        const emailContext = await this.resolveEmailContext(row);
        const ok = await this.emailSender.sendEmail({
          receiver: { email: recipient.email, name: recipient.displayName },
          subject: this.notificationSubject(row, emailContext),
          emailContent: this.buildEmailContent(row, recipient, emailContext),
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
    context: IRmaEmailContext,
  ): string {
    const ticketId = this.positiveInteger(row.TicketIdId);
    const details = [
      { label: "Mã RMA", value: context.code },
      {
        label: "Phiếu liên quan",
        value: context.ticketCode || (ticketId ? `#${ticketId}` : "Không áp dụng"),
      },
      { label: "Nội dung cập nhật", value: this.notificationEventLabel(row) || "Có cập nhật mới" },
      { label: "Trạng thái RMA", value: this.rmaStatusLabel(context.status) },
    ];

    if (context.customerName) details.push({ label: "Khách hàng", value: context.customerName });
    if (context.projectName) details.push({ label: "Dự án", value: context.projectName });
    if (context.oldDeviceName) details.push({ label: "Thiết bị", value: context.oldDeviceName });
    if (context.oldSerial) details.push({ label: "Serial thiết bị", value: context.oldSerial });
    if (context.newDeviceName) details.push({ label: "Thiết bị thay thế", value: context.newDeviceName });
    if (context.newSerial) details.push({ label: "Serial thiết bị thay thế", value: context.newSerial });
    if (context.vendorName) details.push({ label: "Hãng", value: context.vendorName });
    if (context.vendorSrNumber) details.push({ label: "Số SR hãng", value: context.vendorSrNumber });
    if (context.vendorRmaNumber) details.push({ label: "Mã RMA hãng", value: context.vendorRmaNumber });
    if (context.ownerName) details.push({ label: "Người phụ trách", value: context.ownerName });
    if (context.outcome) details.push({ label: "Hướng xử lý", value: this.rmaOutcomeLabel(context.outcome) });

    return renderStandardEmailHtml({
      brandName: "CTIN - TSS",
      headerTitle: "HỆ THỐNG QUẢN LÝ HỖ TRỢ KỸ THUẬT CTIN - TSS",
      title: "THÔNG BÁO CẬP NHẬT TIẾN TRÌNH RMA",
      greeting: `Kính gửi ${recipient.displayName || recipient.email},`,
      intro: `Hệ thống TSS thông báo có cập nhật mới liên quan đến yêu cầu bảo hành/đổi trả thiết bị (RMA) ${context.code}.`,
      details: details.concat({
        label: "Hướng dẫn",
        value: "Vui lòng mở ứng dụng TSS để xem chi tiết tiến trình RMA và thực hiện các bước tiếp theo.",
      }),
      cta: {
        label: "Mở ứng dụng TSS",
        url: ticketId
          ? generateDeepLinkWithParams(
            ENV_WEBPART_ID,
            "ticketDetail",
            ENV_TEAMS_APP_ID_TSS,
            ticketId,
            undefined,
            "Mở ứng dụng TSS",
          )
          : generateDeepLinkWithParams(
            ENV_WEBPART_ID,
            "tickets",
            ENV_TEAMS_APP_ID_TSS,
            undefined,
            undefined,
            "Mở ứng dụng TSS",
          ),
      },
    });
  }

  private async resolveEmailContext(row: IRmaNotificationRow): Promise<IRmaEmailContext> {
    const fallback: IRmaEmailContext = {
      code: this.rmaCodeFromTitle(row.Title),
      ticketCode: this.positiveInteger(row.TicketIdId)
        ? `#${this.positiveInteger(row.TicketIdId)}`
        : undefined,
    };
    const rmaCaseId = this.rmaCaseId(row);
    if (!rmaCaseId || !ENV_TSS_RMA_CASES_LIST_TITLE) return fallback;

    let rmaCase: SharePointRow | undefined;
    try {
      rmaCase = await this.getItemById<SharePointRow>(ENV_TSS_RMA_CASES_LIST_TITLE, rmaCaseId, {
        select: RMA_CASE_SELECT.slice(),
        expand: RMA_CASE_EXPAND.slice(),
      });
    } catch (_caught) {
      // Rendering must remain deliverable if an optional display lookup is unavailable.
      return fallback;
    }
    if (!rmaCase) return fallback;

    const ticketLookup = this.lookupObject(rmaCase.TicketId);
    const customerLookup = this.lookupObject(rmaCase.CustomerId);
    const projectLookup = this.lookupObject(rmaCase.ProjectId);
    const oldDeviceLookup = this.lookupObject(rmaCase.OldDeviceId);
    const newDeviceLookup = this.lookupObject(rmaCase.NewDeviceId);
    const ownerLookup = this.lookupObject(rmaCase.OwnerId);
    const vendorLookup = this.lookupObject(rmaCase.VendorId);

    const customerId = this.lookupId(customerLookup, rmaCase.CustomerIdId);
    const projectId = this.lookupId(projectLookup, rmaCase.ProjectIdId);
    const oldDeviceId = this.lookupId(oldDeviceLookup, rmaCase.OldDeviceIdId);
    const newDeviceId = this.lookupId(newDeviceLookup, rmaCase.NewDeviceIdId);
    const nestedCustomerName = this.textValue(customerLookup?.CustomerName);
    const nestedProjectName = this.textValue(projectLookup?.ProjectName);
    const nestedOldDeviceName = this.textValue(oldDeviceLookup?.DeviceName);
    const nestedNewDeviceName = this.textValue(newDeviceLookup?.DeviceName);
    const [customer, project, oldDevice, newDevice] = await Promise.all([
      this.readCatalogItem(
        ENV_TSS_CUSTOMERS_LIST_TITLE,
        nestedCustomerName ? undefined : customerId,
        ["Id", "CustomerCode", "CustomerName"],
      ),
      this.readCatalogItem(
        ENV_TSS_PROJECTS_LIST_TITLE,
        nestedProjectName ? undefined : projectId,
        ["Id", "ProjectCode", "ProjectName"],
      ),
      this.readCatalogItem(
        ENV_TSS_DEVICES_LIST_TITLE,
        nestedOldDeviceName ? undefined : oldDeviceId,
        ["Id", "DeviceCode", "DeviceName", "SerialNumberNormalized"],
      ),
      this.readCatalogItem(
        ENV_TSS_DEVICES_LIST_TITLE,
        nestedNewDeviceName ? undefined : newDeviceId,
        ["Id", "DeviceCode", "DeviceName", "SerialNumberNormalized"],
      ),
    ]);

    return {
      code: this.textValue(rmaCase.Title) || fallback.code,
      ticketCode: this.textValue(ticketLookup?.TicketCode)
        || this.textValue(ticketLookup?.Title)
        || fallback.ticketCode,
      customerName: nestedCustomerName
        || this.textValue(customer?.CustomerName)
        || this.textValue(customerLookup?.Title)
        || this.textValue(customerLookup?.CustomerCode),
      projectName: nestedProjectName
        || this.textValue(project?.ProjectName)
        || this.textValue(project?.Title)
        || this.textValue(projectLookup?.ProjectCode),
      oldDeviceName: nestedOldDeviceName
        || this.textValue(oldDevice?.DeviceName)
        || this.textValue(oldDevice?.Title)
        || this.textValue(oldDeviceLookup?.DeviceCode),
      newDeviceName: nestedNewDeviceName
        || this.textValue(newDevice?.DeviceName)
        || this.textValue(newDevice?.Title)
        || this.textValue(newDeviceLookup?.DeviceCode),
      oldSerial: this.textValue(rmaCase.OldSerialSnapshot)
        || this.textValue(oldDevice?.SerialNumberNormalized),
      newSerial: this.textValue(rmaCase.NewSerialCandidate)
        || this.textValue(newDevice?.SerialNumberNormalized),
      ownerName: this.textValue(ownerLookup?.FullName)
        || this.textValue(ownerLookup?.Title)
        || this.textValue(ownerLookup?.Email),
      vendorName: this.textValue(vendorLookup?.VendorName)
        || this.textValue(vendorLookup?.Title)
        || this.textValue(vendorLookup?.VendorID),
      vendorSrNumber: this.textValue(rmaCase.VendorSrNumber),
      vendorRmaNumber: this.textValue(rmaCase.VendorRmaNumber),
      status: this.textValue(rmaCase.Status),
      outcome: this.textValue(rmaCase.OutcomeType),
    };
  }

  private readCatalogItem(
    listTitle: string | undefined,
    id: number | undefined,
    select: string[],
  ): Promise<SharePointRow | undefined> {
    if (!listTitle || !id) return Promise.resolve(undefined);
    return this.getItemById<SharePointRow>(listTitle, id, { select }).catch(() => undefined);
  }

  private notificationTitle(rmaCode: unknown, rmaCaseId: number, type: string): string {
    const code = this.textValue(rmaCode) || `RMA-${rmaCaseId}`;
    return `Cập nhật ${code} - ${RMA_EVENT_LABELS[type] || "Có cập nhật mới"}`;
  }

  private notificationSubject(row: IRmaNotificationRow, context: IRmaEmailContext): string {
    const eventLabel = this.notificationEventLabel(row);
    return eventLabel
      ? `Cập nhật ${context.code} - ${eventLabel}`
      : `Cập nhật ${context.code}`;
  }

  private notificationEventLabel(row: IRmaNotificationRow): string | undefined {
    const title = this.textValue(row.Title);
    if (!title) return undefined;
    const separatorIndex = title.indexOf(" - ");
    if (/^Cập nhật\s+/i.test(title) && separatorIndex >= 0) {
      const label = this.textValue(title.slice(separatorIndex + 3));
      if (!label) return undefined;
      return RMA_EVENT_LABELS[label]
        || (/[À-ỹ]/.test(label) ? label : "Có cập nhật mới");
    }
    const eventType = Object.keys(RMA_EVENT_LABELS).find((key) =>
      title.toLowerCase().endsWith(`-${key.toLowerCase()}`));
    return eventType ? RMA_EVENT_LABELS[eventType] : undefined;
  }

  private rmaCodeFromTitle(value: unknown): string {
    const title = this.textValue(value);
    if (!title) return "RMA";
    const withoutPrefix = title.replace(/^Cập nhật\s+/i, "");
    const separatorIndex = withoutPrefix.indexOf(" - ");
    if (separatorIndex > 0) return withoutPrefix.slice(0, separatorIndex).trim();
    const eventType = Object.keys(RMA_EVENT_LABELS).find((key) =>
      withoutPrefix.toLowerCase().endsWith(`-${key.toLowerCase()}`));
    if (eventType) return withoutPrefix.slice(0, -(eventType.length + 1)).trim();
    return withoutPrefix;
  }

  private rmaCaseId(row: IRmaNotificationRow): number | undefined {
    const entityKey = this.textValue(row.EntityKey);
    const entityMatch = entityKey?.match(/^RMA:(\d+)$/i);
    if (entityMatch) return this.positiveInteger(entityMatch[1]);
    const titleMatch = this.rmaCodeFromTitle(row.Title).match(/^RMA-(\d+)$/i);
    return titleMatch ? this.positiveInteger(titleMatch[1]) : undefined;
  }

  private rmaStatusLabel(value: unknown): string {
    return (this.textValue(value) && RMA_STATUS_LABELS[this.textValue(value) as string]) || "Đang cập nhật";
  }

  private rmaOutcomeLabel(value: unknown): string {
    return (this.textValue(value) && RMA_OUTCOME_LABELS[this.textValue(value) as string]) || "Chưa xác định";
  }

  private lookupObject(value: unknown): SharePointRow | undefined {
    return value && typeof value === "object" && !Array.isArray(value)
      ? value as SharePointRow
      : undefined;
  }

  private lookupId(lookup: SharePointRow | undefined, directValue: unknown): number | undefined {
    return this.positiveInteger(lookup?.Id) || this.positiveInteger(directValue);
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

