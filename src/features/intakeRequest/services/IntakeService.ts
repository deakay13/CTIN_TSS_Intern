import type {
  IIntakeConvertPayload,
  IIntakeFilter,
  IIntakeIntegrationLog,
  IIntakeRejectPayload,
  IIntakeRequest,
  IQuickIntakePayload,
} from "../models/IIntakeRequest";
import type {
  IIntakeRequestRepository,
  IIntakeAttachmentRepository,
  IIntakeLogRepository,
} from "../models/IIntakeRepositories";

export interface IIntakeNotificationSummary {
  totalNew: number;
  criticalCount: number;
  activeAlerts: readonly string[];
  activeNotifications: readonly string[];
}

export default class IntakeService {
  public constructor(
    private readonly requestRepo: IIntakeRequestRepository,
    private readonly attachmentRepo: IIntakeAttachmentRepository,
    private readonly logRepo: IIntakeLogRepository
  ) {}

  public async fetchIntakeRequests(filter?: IIntakeFilter): Promise<readonly IIntakeRequest[]> {
    return this.requestRepo.getIntakeRequests(filter);
  }

  public async getIntakeById(id: number): Promise<IIntakeRequest | undefined> {
    const item = await this.requestRepo.getIntakeById(id);
    if (!item) return undefined;
    const attachments = await this.attachmentRepo.getAttachmentsForIntake(id);
    return { ...item, attachments: attachments.length > 0 ? attachments : item.attachments };
  }

  public async getNotificationSummary(): Promise<IIntakeNotificationSummary> {
    const all = await this.requestRepo.getIntakeRequests();
    const newItems = all.filter((item) => item.status === "New");
    const criticalItems = all.filter((item) => item.severity === "Critical" || item.severity === "High");

    const alertsSet = new Set<string>();
    const notifsSet = new Set<string>();

    all.forEach((item) => {
      if (item.alerts) {
        if (item.severity === "Critical" || item.severity === "High") {
          item.alerts.forEach((alert) => alertsSet.add(alert));
        } else {
          item.alerts.forEach((alert) => notifsSet.add(alert));
        }
      }
    });

    const defaultOperationalNotifs = [
      "Thông báo: Tổng đài Hotline 1900-xxxx hỗ trợ 24/7 đang vận hành ổn định.",
      "Lịch bảo trì: Nâng cấp đường truyền Leased Line Datacenter vào 23:00 hôm nay.",
      "Quy trình nghiệp vụ: Đã cập nhật biểu mẫu RMA đổi trả thiết bị viễn thông Cisco/Fortinet.",
      "Tích hợp hệ thống: Kênh MS Teams Bot & Zalo OA đã hoàn tất đồng bộ với bộ phận HTKT.",
      "Cảnh báo hạ tầng: Nhắc nhở gia hạn chứng thư SSL máy chủ Gateway trước ngày 10/08/2026.",
    ];

    defaultOperationalNotifs.forEach((n) => notifsSet.add(n));

    return {
      totalNew: newItems.length,
      criticalCount: criticalItems.length,
      activeAlerts: Array.from(alertsSet),
      activeNotifications: Array.from(notifsSet),
    };
  }

  public async acknowledgeRequest(id: number): Promise<void> {
    await this.requestRepo.acknowledgeIntake(id);
  }

  public async fetchIntegrationLogs(): Promise<readonly IIntakeIntegrationLog[]> {
    return this.logRepo.getIntegrationLogs();
  }

  public async submitQuickIntake(payload: IQuickIntakePayload): Promise<IIntakeRequest> {
    if (!payload.senderName.trim() || !payload.subject.trim() || !payload.content.trim()) {
      throw new Error("Vui lòng điền đầy đủ Họ tên người gửi, Tiêu đề và Nội dung yêu cầu.");
    }
    return this.requestRepo.submitQuickIntake(payload);
  }

  public async convertIntakeToTicket(payload: IIntakeConvertPayload): Promise<void> {
    if (!payload.category.trim() || !payload.assignee.trim()) {
      throw new Error("Vui lòng chọn Phân loại Dịch vụ và Kỹ thuật viên xử lý.");
    }
    await this.requestRepo.convertIntakeToTicket(payload);
  }

  public async rejectIntakeRequest(payload: IIntakeRejectPayload): Promise<void> {
    if (!payload.reason.trim()) {
      throw new Error("Vui lòng nhập lý do từ chối hoặc chọn phiếu trùng lặp.");
    }
    await this.requestRepo.rejectIntakeRequest(payload);
  }

  public async updateIntakeRequest(id: number, payload: import("../models/IIntakeRequest").IIntakeUpdatePayload): Promise<void> {
    if (!payload.subject.trim() || !payload.content.trim()) {
      throw new Error("Vui lòng điền Tiêu đề và Nội dung yêu cầu.");
    }
    await this.requestRepo.updateIntakeRequest(id, payload);
  }

  public async retryIntegrationSync(channelId: number): Promise<void> {
    await this.logRepo.retryIntegrationSync(channelId);
  }

  public async checkDuplicateQuickIntake(subject: string, content: string): Promise<boolean> {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    
    // Get items from last 24h
    const recentItems = await this.requestRepo.getIntakeRequests({ fromDate: yesterday.toISOString() });
    
    // Check if any item matches subject and content (ignore case and trim)
    const normSubject = subject.trim().toLowerCase();
    const normContent = content.trim().toLowerCase();
    
    return recentItems.some(item => 
      item.subject.trim().toLowerCase() === normSubject && 
      item.content.trim().toLowerCase() === normContent
    );
  }
}
