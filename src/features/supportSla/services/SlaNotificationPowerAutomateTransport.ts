import { PowerAutomateEmailService } from "@core/services";
import { generateDeepLinkWithParams } from "@core/helper/teamsDeepLinkHelper";
import {
  ENV_DISABLE_NOTIFICATIONS,
  ENV_TEAMS_APP_ID_TSS,
  ENV_WEBPART_ID,
} from "@config/EnvConfig";
import { renderStandardEmailHtml } from "@features/supportCore/email/standardEmailRenderer";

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

    const target = targetLabels[record.target] || record.target;
    const action = actionLabels[record.action] || record.action;
    const title = notificationTitle(record);
    const reason = notificationReason(record, target);

    const emailContent = renderStandardEmailHtml({
      brandName: "CTIN - TSS",
      headerTitle: "HỆ THỐNG QUẢN LÝ HỖ TRỢ KỸ THUẬT CTIN - TSS",
      title: `[SLA] ${title.toUpperCase()} - ${record.ticketCode}`,
      greeting: "Kính gửi Bộ phận Xử lý Hỗ trợ Kỹ thuật,",
      intro: `Hệ thống ghi nhận cảnh báo vi phạm chỉ số cam kết chất lượng dịch vụ (SLA) đối với phiếu hỗ trợ kỹ thuật #${record.ticketCode}.`,
      details: [
        { label: "Mã phiếu", value: record.ticketCode },
        { label: "Mốc SLA", value: target },
        { label: "Hành động", value: action },
        { label: "Lý do cảnh báo", value: reason },
        {
          label: "Thời điểm ghi nhận",
          value: record.createdAt.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }),
        },
        {
          label: "Yêu cầu xử lý",
          value: "Vui lòng kiểm tra và xử lý phiếu kịp thời để tránh tiếp tục vi phạm SLA.",
        },
      ],
      cta: {
        label: "Xem chi tiết phiếu",
        url: generateDeepLinkWithParams(
          ENV_WEBPART_ID,
          "ticketDetail",
          ENV_TEAMS_APP_ID_TSS,
          record.ticketId,
          undefined,
          "Xem chi tiết phiếu",
        ),
      },
    });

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
      subject: `[SLA] ${title} - ${record.ticketCode} - ${target}`,
      emailContent,
    });
    if (!sent) {
      throw new Error("Power Automate không xác nhận gửi email SLA.");
    }
  }
}

