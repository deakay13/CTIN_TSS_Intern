import { PowerAutomateEmailService } from "@core/services";
import { ENV_DISABLE_NOTIFICATIONS } from "@config/EnvConfig";

import type {
  ISlaNotificationOutboxRecord,
} from "../models/ISlaNotification";
import type { ISlaNotificationTransport } from "./SlaNotificationOutboxProcessor";

const actionLabels: Record<string, string> = {
  Warn: "Gửi cảnh báo",
  L1: "Chuyển cấp độ 1",
  L2: "Chuyển cấp độ 2",
  L3: "Chuyển cấp độ 3",
  Leadership: "Thông báo lãnh đạo",
};

const targetLabels: Record<string, string> = {
  response: "Phản hồi đầu tiên",
  onsite: "Xử lý trực tiếp",
  workaround: "Khắc phục tạm thời",
  resolution: "Xử lý hoàn tất",
};

const notificationTitle = (record: ISlaNotificationOutboxRecord): string =>
  record.action === "Warn" ? "Cảnh báo SLA" : (actionLabels[record.action] || record.action);

const notificationReason = (record: ISlaNotificationOutboxRecord, target: string): string => {
  if (record.action === "Warn") {
    return `Ticket đã đến ngưỡng cảnh báo SLA tại mốc ${target}.`;
  }
  return `Ticket đã đến ngưỡng ${actionLabels[record.action] || record.action} tại mốc ${target}.`;
};

const escapeHtml = (value: string): string => value
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  .replace(/'/g, "&#39;");

/** Sends email notification records through the configured Power Automate flow. */
export default class SlaNotificationPowerAutomateTransport
implements ISlaNotificationTransport {
  public async send(record: ISlaNotificationOutboxRecord): Promise<void> {
    if (ENV_DISABLE_NOTIFICATIONS) {
      throw new Error("Chức năng gửi thông báo đang bị tắt; email SLA chưa được gửi.");
    }
    if (record.channel !== "Email") {
      throw new Error(`Kênh gửi ${record.channel} chưa được cấu hình cho hàng đợi SLA.`);
    }
    if (!record.recipients.length) {
      throw new Error("Thông báo SLA không có người nhận.");
    }

    const ticketCode = escapeHtml(record.ticketCode);
    const target = escapeHtml(targetLabels[record.target] || record.target);
    const action = escapeHtml(actionLabels[record.action] || record.action);
    const title = notificationTitle(record);
    const reason = escapeHtml(notificationReason(record, targetLabels[record.target] || record.target));
    const sent = await PowerAutomateEmailService.sendDirectEmail({
      idempotencyKey: record.idempotencyKey,
      notificationLogId: record.id,
      ticketId: record.ticketId,
      ticketCode: record.ticketCode,
      action: record.action,
      target: record.target,
      channel: record.channel,
      receiver: {
        email: record.recipients.join(";"),
        name: "Người nhận cảnh báo SLA",
      },
      subject: `[SLA] ${title} - ${record.ticketCode} - ${targetLabels[record.target] || record.target}`,
      emailContent: [
        `<p><strong>${escapeHtml(title)}</strong> cho phiếu <strong>${ticketCode}</strong>.</p>`,
        `<p><strong>Lý do:</strong> ${reason}</p>`,
        `<p><strong>Hành động:</strong> ${action}<br/>`,
        `<strong>Mốc SLA:</strong> ${target}<br/>`,
        `<strong>Thời điểm tạo:</strong> ${escapeHtml(record.createdAt.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }))}</p>`,
        "<p><strong>Yêu cầu xử lý:</strong> Vui lòng kiểm tra và xử lý phiếu để tránh tiếp tục vi phạm SLA.</p>",
      ].join(""),
    });
    if (!sent) {
      throw new Error("Power Automate không xác nhận gửi email SLA.");
    }
  }
}
