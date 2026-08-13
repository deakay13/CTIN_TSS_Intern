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
  unrepliedNotifications: readonly string[];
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
    if (item.recordOrigin === "bridge") return item;
    const attachments = await this.attachmentRepo.getAttachmentsForIntake(id);
    return { ...item, attachments: (attachments.length > 0 ? attachments : item.attachments) as readonly import("../models/IIntakeRequest").IIntakeAttachment[] };
  }

  private async resolveSharePointIntakeId(id: number, knownItem?: IIntakeRequest): Promise<number> {
    const item = knownItem || await this.queryRepo.getIntakeById(id);
    if (!item) throw new Error("Yêu cầu tiếp nhận không tồn tại.");
    return item.recordOrigin === "bridge" ? this.commandRepo.ensureSharePointIntake(item) : item.id;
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
    const criticalItems = []; // No longer needed

    const alertsSet = new Set<string>();
    const notifsSet = new Set<string>();
    const unrepliedSet = new Set<string>();

    all.forEach((item) => {
      // 1. Thông báo cho Intake mới nhận (Chỉ dựa vào Trạng thái New)
      if (item.status === "New") {
        alertsSet.add(`[MỚI] Có phiếu Intake mới từ kênh ${item.source}: "${item.subject}". Cần phân loại và xử lý ngay.`);
      }

      // 2. Thông báo Intake cần bổ sung thông tin
      if (item.status !== "Rejected" && item.status !== "Duplicate" && item.status !== "Confirmed") {
        const missing = [];
        if (!item.suggestedCustomerId) missing.push("Khách hàng");
        if (!item.suggestedProjectId) missing.push("Dự án");
        if (!item.suggestedDeviceId) missing.push("Thiết bị");
        if (!item.suggestedSerial) missing.push("Số Serial");
        
        if (missing.length > 0) {
          notifsSet.add(`[THIẾU THÔNG TIN] Phiếu "${item.subject}" chưa xác định được: ${missing.join(", ")}.`);
        }
      }

      // 3. Thông báo Intake đã Confirmed nhưng chưa gửi Email phản hồi
      if (item.status === "Confirmed" && !item.isReplied) {
        unrepliedSet.add(`[CHƯA PHẢN HỒI] Phiếu "${item.subject}" đã tạo Ticket nhưng chưa gửi Email phản hồi cho khách.`);
      }
    });

    return {
      totalNew: newItems.length,
      criticalCount: criticalItems.length,
      activeAlerts: Array.from(alertsSet),
      activeNotifications: Array.from(notifsSet),
      unrepliedNotifications: Array.from(unrepliedSet),
    };
  }

  public async acknowledgeRequest(id: number): Promise<void> {
    try {
      const sharePointId = await this.resolveSharePointIntakeId(id);
      await this.commandRepo.updateIntake(sharePointId, { Status: "InReview" });
      this.logRepo.addNotificationLog({
        status: "Success",
        intakeId: sharePointId,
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

  public async markIntakeAsReplied(id: number): Promise<void> {
    try {
      const sharePointId = await this.resolveSharePointIntakeId(id);
      await this.commandRepo.updateIntake(sharePointId, { IsReply: true });
    } catch (err) {
      console.error("[IntakeService] Error marking intake as replied:", err);
      throw err;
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
      const sharePointId = await this.resolveSharePointIntakeId(payload.intakeId, intake);
      const updatePayload: Record<string, unknown> = { Status: "Confirmed" };
      if (payload.confirmedTicketId) updatePayload.ConfirmedTicketIdId = payload.confirmedTicketId;
      if (payload.note) updatePayload.Note = payload.note;
      
      await this.commandRepo.updateIntake(sharePointId, updatePayload);

      this.logRepo.addNotificationLog({
        status: "Success",
        intakeId: sharePointId,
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
        const sharePointId = await this.resolveSharePointIntakeId(payload.intakeId, intake);
        await this.commandRepo.updateIntake(sharePointId, { Status: "InReview" });
        this.logRepo.addNotificationLog({
          status: "Success",
          intakeId: sharePointId,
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
      const sharePointId = await this.resolveSharePointIntakeId(payload.intakeId);
      const updatePayload: Record<string, unknown> = {
        Status: "Rejected",
        RejectionReason: payload.reasonCode,
      };
      if (payload.note) updatePayload.Note = payload.note;

      await this.commandRepo.updateIntake(sharePointId, updatePayload);
      
      this.logRepo.addNotificationLog({
        status: "Success",
        intakeId: sharePointId,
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

  public async systemPatchIntakeMetadata(id: number, metadata: { suggestedCustomerId?: number; suggestedProjectId?: number; suggestedSerial?: number; suggestedDeviceId?: number }): Promise<void> {
    try {
      const sharePointId = await this.resolveSharePointIntakeId(id);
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
      if (metadata.suggestedDeviceId !== undefined) {
        updatePayload.SuggestedDeviceIdId = metadata.suggestedDeviceId;
      }
      if (Object.keys(updatePayload).length > 0) {
        await this.commandRepo.updateIntake(sharePointId, updatePayload);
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
      const sharePointId = await this.resolveSharePointIntakeId(id);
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

      await this.commandRepo.updateIntake(sharePointId, updatePayload);

      if (payload.deletedAttachmentNames && payload.deletedAttachmentNames.length > 0) {
        const deletePromises = payload.deletedAttachmentNames.map((fileName) =>
          this.attachmentRepo.deleteIntakeAttachment(sharePointId, fileName)
        );
        await Promise.allSettled(deletePromises);
      }

      if (payload.attachments && payload.attachments.length > 0) {
        const uploadPromises = payload.attachments.map((att) => {
          if (att.file) return this.attachmentRepo.uploadIntakeAttachment(sharePointId, att.file, att.fileName);
          return Promise.resolve();
        });
        await Promise.allSettled(uploadPromises);
      }

      this.logRepo.addNotificationLog({
        channel: payload.source,
        status: "Success",
        intakeId: sharePointId,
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
