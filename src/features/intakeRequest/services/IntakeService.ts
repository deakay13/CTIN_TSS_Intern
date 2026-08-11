import type {
  IIntakeConvertPayload,
  IIntakeFilter,
  IIntakeIntegrationLog,
  IIntakeRejectPayload,
  IIntakeRequest,
  IQuickIntakePayload,
} from "../models/IIntakeRequest";
import type {
  IIntakeQueryRepository,
  IIntakeCommandRepository,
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
    private readonly queryRepo: IIntakeQueryRepository,
    private readonly commandRepo: IIntakeCommandRepository,
    private readonly attachmentRepo: IIntakeAttachmentRepository,
    private readonly logRepo: IIntakeLogRepository
  ) {}

  public async fetchIntakeRequests(filter?: IIntakeFilter): Promise<readonly IIntakeRequest[]> {
    return this.queryRepo.getIntakeRequests(filter);
  }

  public async getIntakeById(id: number): Promise<IIntakeRequest | undefined> {
    const item = await this.queryRepo.getIntakeById(id);
    if (!item) return undefined;
    const attachments = await this.attachmentRepo.getAttachmentsForIntake(id);
    return { ...item, attachments: (attachments.length > 0 ? attachments : item.attachments) as readonly import("../models/IIntakeRequest").IIntakeAttachment[] };
  }

  public async getIntakeForConversion(id: number): Promise<IIntakeRequest> {
    const item = await this.getIntakeById(id);
    if (!item) {
      throw new Error("Yêu cầu tiếp nhận không tồn tại.");
    }
    if (item.status === "Confirmed" || item.status === "Rejected" || item.status === "Duplicate") {
      throw new Error(`Yêu cầu tiếp nhận ở trạng thái ${item.status} không thể chuyển đổi.`);
    }
    return item;
  }

  public async getNotificationSummary(): Promise<IIntakeNotificationSummary> {
    const all = await this.queryRepo.getIntakeRequests();
    const newItems = all.filter((item) => item.status === "New");
    const criticalItems = all.filter((item) => item.level === "Critical" || item.level === "High");
    
    const sorted = [...all].sort((a, b) => {
      const aIsCritical = a.level === "Critical" || a.level === "High";
      const bIsCritical = b.level === "Critical" || b.level === "High";
      if (aIsCritical && !bIsCritical) return -1;
      if (!aIsCritical && bIsCritical) return 1;
      return 0;
    });

    const alertsSet = new Set<string>();
    const notifsSet = new Set<string>();

    sorted.forEach((item) => {
      if (item.alerts) {
        if (item.level === "Critical" || item.level === "High") {
          item.alerts.forEach((alert) => alertsSet.add(alert));
        } else {
          item.alerts.forEach((alert) => notifsSet.add(alert));
        }
      }
    });

    const defaultOperationalNotifs = [
      "Thông báo: Tổng đài Hotline hỗ trợ 24/7 đang vận hành ổn định.",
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
    try {
      await this.commandRepo.updateIntake(id, { Status: "InReview" });
      this.logRepo.addNotificationLog({
        status: "Success",
        intakeId: id,
        sourceModule: "Intake",
        actionType: "Acknowledge",
        idempotencyKey: `Intake-Acknowledge-${id}`,
        entityKey: `Intake-${id}`,
      });
    } catch (error: any) {
      this.logRepo.addNotificationLog({
        status: "Failed",
        intakeId: id,
        sourceModule: "Intake",
        actionType: "Acknowledge",
        idempotencyKey: `Intake-Acknowledge-Failed-${id}`,
        entityKey: `Intake-${id}`,
        lastError: error.message || String(error),
      });
      throw error;
    }
  }

  public async fetchIntegrationLogs(): Promise<readonly IIntakeIntegrationLog[]> {
    return this.logRepo.getIntegrationLogs();
  }

  public async submitQuickIntake(payload: IQuickIntakePayload): Promise<IIntakeRequest> {
    if (!payload.senderName.trim() || !payload.subject.trim() || !payload.content.trim()) {
      throw new Error("Vui lòng điền đầy đủ Họ tên người gửi, Tiêu đề và Nội dung yêu cầu.");
    }

    try {
      const isDup = await this.queryRepo.checkDuplicateIntake(payload);
      if (isDup) throw new Error("Phát hiện trùng lặp dữ liệu Intake. Vui lòng kiểm tra lại.");

      let severityId: number | undefined;
      if (payload.level) {
        severityId = await this.queryRepo.getSeverityIdByLevel(payload.level);
      }

      const createdId = await this.commandRepo.createIntake(payload, severityId);

      if (payload.attachments && payload.attachments.length > 0) {
        const uploadPromises = payload.attachments.map(att => {
          if (att.file) return this.attachmentRepo.uploadIntakeAttachment(createdId, att.file, att.fileName);
          return Promise.resolve();
        });
        await Promise.allSettled(uploadPromises);
      }

      this.logRepo.addNotificationLog({
        channel: payload.source,
        status: "Success",
        intakeId: createdId,
        sourceModule: "Intake",
        actionType: "Create",
        idempotencyKey: `Intake-Create-${createdId}`,
        entityKey: `Intake-${createdId}`,
      });

      const newItem = await this.getIntakeById(createdId);
      if (!newItem) throw new Error("Tạo thành công nhưng không thể tải lại dữ liệu mới.");
      return newItem;
    } catch (error: any) {
      this.logRepo.addNotificationLog({
        channel: payload.source,
        status: "Failed",
        sourceModule: "Intake",
        actionType: "Create",
        idempotencyKey: `Intake-Create-Failed`,
        entityKey: `Intake-New`,
        lastError: error.message || String(error),
      });
      throw error;
    }
  }

  public async convertIntakeToTicket(payload: IIntakeConvertPayload): Promise<void> {
    const intake = await this.queryRepo.getIntakeById(payload.intakeId);
    if (!intake) throw new Error("Yêu cầu không tồn tại.");
    if (!intake.subject?.trim() || !intake.content?.trim() || !intake.source?.trim() || !intake.senderName?.trim()) {
      throw new Error("Vui lòng bổ sung đầy đủ Tóm tắt, Mô tả, Kênh tiếp nhận và Tên người yêu cầu trước khi chuyển đổi.");
    }
    try {
      const updatePayload: Record<string, unknown> = { Status: "Confirmed" };
      if (payload.confirmedTicketId) updatePayload.ConfirmedTicketIdId = payload.confirmedTicketId;
      if (payload.note) updatePayload.Note = payload.note;
      
      await this.commandRepo.updateIntake(payload.intakeId, updatePayload);

      this.logRepo.addNotificationLog({
        status: "Success",
        intakeId: payload.intakeId,
        sourceModule: "Intake",
        actionType: "Convert",
        idempotencyKey: `Intake-Convert-${payload.intakeId}`,
        entityKey: `Intake-${payload.intakeId}`,
      });
    } catch (error: any) {
      this.logRepo.addNotificationLog({
        status: "Failed",
        intakeId: payload.intakeId,
        sourceModule: "Intake",
        actionType: "Convert",
        idempotencyKey: `Intake-Convert-Failed-${payload.intakeId}`,
        entityKey: `Intake-${payload.intakeId}`,
        lastError: error.message || String(error),
      });
      throw error;
    }
  }

  public async autoConvertIntake(payload: IIntakeConvertPayload): Promise<void> {
    const intake = await this.queryRepo.getIntakeById(payload.intakeId);
    if (intake && (!intake.subject?.trim() || !intake.content?.trim() || !intake.source?.trim() || !intake.senderName?.trim())) {
      try {
        await this.commandRepo.updateIntake(payload.intakeId, { Status: "InReview" });
        this.logRepo.addNotificationLog({
          status: "Success",
          intakeId: payload.intakeId,
          sourceModule: "Intake",
          actionType: "AutoConvertInReview",
          idempotencyKey: `Intake-AutoConvert-${payload.intakeId}`,
          entityKey: `Intake-${payload.intakeId}`,
        });
      } catch (error: any) {
        this.logRepo.addNotificationLog({
          status: "Failed",
          intakeId: payload.intakeId,
          sourceModule: "Intake",
          actionType: "AutoConvertInReview",
          idempotencyKey: `Intake-AutoConvert-Failed-${payload.intakeId}`,
          entityKey: `Intake-${payload.intakeId}`,
          lastError: error.message || String(error),
        });
        throw error;
      }
      return;
    }
    await this.convertIntakeToTicket(payload);
  }

  public async rejectIntakeRequest(payload: IIntakeRejectPayload): Promise<void> {
    if (!payload.reason.trim()) {
      throw new Error("Vui lòng nhập lý do từ chối hoặc chọn phiếu trùng lặp.");
    }
    try {
      const updatePayload: Record<string, unknown> = {
        Status: "Rejected",
        RejectionReason: payload.reasonCode,
      };
      if (payload.note) updatePayload.Note = payload.note;

      await this.commandRepo.updateIntake(payload.intakeId, updatePayload);
      
      this.logRepo.addNotificationLog({
        status: "Success",
        intakeId: payload.intakeId,
        sourceModule: "Intake",
        actionType: "Reject",
        idempotencyKey: `Intake-Reject-${payload.intakeId}`,
        entityKey: `Intake-${payload.intakeId}`,
      });
    } catch (error: any) {
      this.logRepo.addNotificationLog({
        status: "Failed",
        intakeId: payload.intakeId,
        sourceModule: "Intake",
        actionType: "Reject",
        idempotencyKey: `Intake-Reject-Failed-${payload.intakeId}`,
        entityKey: `Intake-${payload.intakeId}`,
        lastError: error.message || String(error),
      });
      throw error;
    }
  }

  public async systemPatchIntakeMetadata(id: number, metadata: { suggestedCustomerId?: number; suggestedProjectId?: number; suggestedSerial?: number }): Promise<void> {
    try {
      const updatePayload: Record<string, unknown> = {};
      if (metadata.suggestedCustomerId !== undefined) {
        updatePayload.SuggestedCustomerIdId = metadata.suggestedCustomerId;
      }
      if (metadata.suggestedProjectId !== undefined) {
        updatePayload.SuggestedProjectIdId = metadata.suggestedProjectId;
      }
      if (metadata.suggestedSerial !== undefined) {
        updatePayload.SuggestedSerialId = metadata.suggestedSerial;
      }
      if (Object.keys(updatePayload).length > 0) {
        await this.commandRepo.updateIntake(id, updatePayload);
      }
    } catch (error) {
      console.error(`[IntakeService] systemPatchIntakeMetadata failed for id ${id}:`, error);
      throw error;
    }
  }

  public async updateIntakeRequest(id: number, payload: import("../models/IIntakeRequest").IIntakeUpdatePayload): Promise<void> {
    if (!payload.subject.trim() || !payload.content.trim()) {
      throw new Error("Vui lòng điền Tiêu đề và Nội dung yêu cầu.");
    }
    try {
      const updatePayload: Record<string, unknown> = {
        Subject: payload.subject,
        BodyOriginal: payload.content,
        SourceType: payload.source,
        SenderName: payload.senderName,
        SenderEmail: payload.senderEmail || "",
        Note: payload.note || "",
      };
      if (payload.suggestedCustomerId) {
        const custId = Number(payload.suggestedCustomerId);
        if (!isNaN(custId)) updatePayload.SuggestedCustomerIdId = custId;
      }
      if (payload.suggestedProjectId) {
        const projId = Number(payload.suggestedProjectId);
        if (!isNaN(projId)) updatePayload.SuggestedProjectIdId = projId;
      }
      if (payload.suggestedSerial) {
        const serialId = Number(payload.suggestedSerial);
        if (!isNaN(serialId)) updatePayload.SuggestedSerialId = serialId;
      }
      if (payload.sourceReferenceUrl) {
        updatePayload.SourceReferenceUrl = { Url: payload.sourceReferenceUrl, Description: "Reference URL" };
      } else {
        updatePayload.SourceReferenceUrl = null;
      }

      await this.commandRepo.updateIntake(id, updatePayload);

      if (payload.deletedAttachmentNames && payload.deletedAttachmentNames.length > 0) {
        const deletePromises = payload.deletedAttachmentNames.map((fileName) =>
          this.attachmentRepo.deleteIntakeAttachment(id, fileName)
        );
        await Promise.allSettled(deletePromises);
      }

      if (payload.attachments && payload.attachments.length > 0) {
        const uploadPromises = payload.attachments.map((att) => {
          if (att.file) return this.attachmentRepo.uploadIntakeAttachment(id, att.file, att.fileName);
          return Promise.resolve();
        });
        await Promise.allSettled(uploadPromises);
      }

      this.logRepo.addNotificationLog({
        channel: payload.source,
        status: "Success",
        intakeId: id,
        sourceModule: "Intake",
        actionType: "Update",
        idempotencyKey: `Intake-Update-${id}`,
        entityKey: `Intake-${id}`,
      });
    } catch (error: any) {
      this.logRepo.addNotificationLog({
        channel: payload.source,
        status: "Failed",
        intakeId: id,
        sourceModule: "Intake",
        actionType: "Update",
        idempotencyKey: `Intake-Update-Failed-${id}`,
        entityKey: `Intake-${id}`,
        lastError: error.message || String(error),
      });
      throw error;
    }
  }

  public async retryIntegrationSync(channelId: number): Promise<void> {
    await this.logRepo.retryIntegrationSync(channelId);
  }

  public async checkDuplicateQuickIntake(payload: Partial<IQuickIntakePayload>): Promise<boolean> {
    return this.queryRepo.checkDuplicateIntake(payload);
  }
}
