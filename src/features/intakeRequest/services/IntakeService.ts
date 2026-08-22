import type { IIntakeConvertPayload, IIntakeFilter, IIntakeIntegrationLog, IIntakeRejectPayload, IIntakeRequest, IQuickIntakePayload, IIntakeUpdatePayload } from "../models/IIntakeRequest";
import type { IIntakeQueryRepository, IIntakeCommandRepository, IIntakeAttachmentRepository, IIntakeLogRepository } from "../models/IIntakeRepositories";
import { IntakeConversionService } from "./IntakeConversionService";

export interface IIntakeNotificationSummary {
  totalNew: number;
  criticalCount: number;
  activeAlerts: readonly string[];
  activeNotifications: readonly string[];
  unrepliedNotifications: readonly string[];
}

export default class IntakeService {
  private readonly conversionService: IntakeConversionService;

  public constructor(
    private readonly queryRepo: IIntakeQueryRepository,
    private readonly commandRepo: IIntakeCommandRepository,
    private readonly attachmentRepo: IIntakeAttachmentRepository,
    private readonly logRepo: IIntakeLogRepository
  ) {
    this.conversionService = new IntakeConversionService(queryRepo, commandRepo, logRepo);
  }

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

  private async cleanupBridgeIntake(item: IIntakeRequest): Promise<void> {
    try {
      await this.queryRepo.removeBridgeIntake?.(item);
    } catch (error) {
      console.warn("[IntakeService] Không thể xóa Intake bridge sau khi đã lưu SharePoint; giữ lại để retry.", error);
    }
  }

  public async getIntakeForConversion(id: number): Promise<IIntakeRequest> {
    const item = await this.getIntakeById(id);
    if (!item) throw new Error("Yêu cầu tiếp nhận không tồn tại.");
    if (item.status === "Confirmed" || item.status === "Rejected" || item.status === "Duplicate") {
      throw new Error(`Yêu cầu tiếp nhận ở trạng thái ${item.status} không thể chuyển đổi.`);
    }
    return item;
  }

  public async getNotificationSummary(preloadedRequests?: readonly IIntakeRequest[]): Promise<IIntakeNotificationSummary> {
    const all = preloadedRequests ?? (await this.queryRepo.getIntakeRequests());
    const newItems = all.filter((item) => item.status === "New");
    const alertsSet = new Set<string>();
    const notifsSet = new Set<string>();
    const unrepliedSet = new Set<string>();

    all.forEach((item) => {
      if (item.status === "New") {
        alertsSet.add(`[MỚI] Có phiếu Intake mới từ kênh ${item.source}: "${item.subject}". Cần phân loại và xử lý ngay.`);
      }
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
      if (item.status === "Confirmed" && !item.isReplied) {
        unrepliedSet.add(`[CHƯA PHẢN HỒI] Phiếu "${item.subject}" đã tạo Ticket nhưng chưa gửi Email phản hồi cho khách.`);
      }
    });

    return {
      totalNew: newItems.length,
      criticalCount: 0,
      activeAlerts: Array.from(alertsSet),
      activeNotifications: Array.from(notifsSet),
      unrepliedNotifications: Array.from(unrepliedSet),
    };
  }

  public async acknowledgeRequest(id: number): Promise<void> {
    try {
      const intake = await this.queryRepo.getIntakeById(id);
      if (!intake) throw new Error("Yêu cầu tiếp nhận không tồn tại.");
      const sharePointId = await this.resolveSharePointIntakeId(id, intake);
      await this.commandRepo.updateIntake(sharePointId, { Status: "InReview" });
      await this.cleanupBridgeIntake(intake);
      this.logRepo.addNotificationLog({
        status: "Success",
        intakeId: sharePointId,
        sourceModule: "Intake",
        actionType: "Acknowledge",
        idempotencyKey: `Intake-Acknowledge-${id}`,
        entityKey: `Intake-${id}`,
      });
    } catch (error: any) {
      this.logRepo.addNotificationLog({ status: "Failed", intakeId: id, sourceModule: "Intake", actionType: "Acknowledge", idempotencyKey: `Intake-Acknowledge-Failed-${id}`, entityKey: `Intake-${id}`, lastError: error.message || String(error) });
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
      if (payload.level) severityId = await this.queryRepo.getSeverityIdByLevel(payload.level);

      const createdId = await this.commandRepo.createIntake(payload, severityId);
      if (payload.attachments && payload.attachments.length > 0) {
        const uploadPromises = payload.attachments.map(att => att.file ? this.attachmentRepo.uploadIntakeAttachment(createdId, att.file, att.fileName) : Promise.resolve());
        await Promise.allSettled(uploadPromises);
      }
      this.logRepo.addNotificationLog({ channel: payload.source, status: "Success", intakeId: createdId, sourceModule: "Intake", actionType: "Create", idempotencyKey: `Intake-Create-${createdId}`, entityKey: `Intake-${createdId}` });
      const newItem = await this.getIntakeById(createdId);
      if (!newItem) throw new Error("Tạo thành công nhưng không thể tải lại dữ liệu mới.");
      return newItem;
    } catch (error: any) {
      this.logRepo.addNotificationLog({ channel: payload.source, status: "Failed", intakeId: 0, sourceModule: "Intake", actionType: "Create", idempotencyKey: `Intake-Create-Failed-${Date.now()}`, entityKey: `Intake-Failed`, lastError: error.message || String(error) });
      throw error;
    }
  }

  public async convertIntakeToTicket(payload: IIntakeConvertPayload): Promise<void> {
    return this.conversionService.convertIntakeToTicket(payload);
  }

  public async autoConvertIntake(payload: IIntakeConvertPayload): Promise<void> {
    return this.conversionService.autoConvertIntake(payload);
  }

  public async rejectIntakeRequest(payload: IIntakeRejectPayload): Promise<void> {
    if (!payload.reason.trim()) throw new Error("Vui lòng nhập lý do từ chối hoặc chọn phiếu trùng lặp.");
    try {
      const intake = await this.queryRepo.getIntakeById(payload.intakeId);
      if (!intake) throw new Error("Yêu cầu tiếp nhận không tồn tại.");
      const sharePointId = await this.resolveSharePointIntakeId(payload.intakeId, intake);
      const statusVal = payload.type === "Duplicate" ? "Duplicate" : "Rejected";
      const updatePayload: Record<string, unknown> = {
        Status: statusVal,
        RejectionReason: payload.reasonCode || payload.reason,
        RejectExplanation: payload.note || payload.reason,
      };
      if (payload.note) updatePayload.Note = payload.note;
      if (payload.masterTicketNumber) updatePayload.MasterTicketNumber = payload.masterTicketNumber;

      await this.commandRepo.updateIntake(sharePointId, updatePayload);
      await this.cleanupBridgeIntake(intake);
      
      this.logRepo.addNotificationLog({
        status: "Success",
        intakeId: sharePointId,
        sourceModule: "Intake",
        actionType: "Reject",
        idempotencyKey: `Intake-Reject-${payload.intakeId}`,
        entityKey: `Intake-${payload.intakeId}`,
      });
    } catch (error: any) {
      this.logRepo.addNotificationLog({ status: "Failed", intakeId: payload.intakeId, sourceModule: "Intake", actionType: "Reject", idempotencyKey: `Intake-Reject-Failed-${payload.intakeId}`, entityKey: `Intake-${payload.intakeId}`, lastError: error.message || String(error) });
      throw error;
    }
  }

  public async systemPatchIntakeMetadata(id: number, metadata: Record<string, unknown>): Promise<void> {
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

  public async updateIntakeRequest(id: number, payload: IIntakeUpdatePayload): Promise<void> {
    if (!payload.subject.trim() || !payload.content.trim()) {
      throw new Error("Vui lòng điền Tiêu đề và Nội dung yêu cầu.");
    }
    try {
      const intake = await this.queryRepo.getIntakeById(id);
      if (!intake) throw new Error("Yêu cầu tiếp nhận không tồn tại.");
      const sharePointId = await this.resolveSharePointIntakeId(id, intake);
      const updatePayload: Record<string, unknown> = {
        Subject: payload.subject, BodyOriginal: payload.content, SourceType: payload.source,
        SenderName: payload.senderName, SenderEmail: payload.senderEmail || "", SenderPhone: payload.senderPhone?.trim() || "", Note: payload.note || "",
      };
      if (payload.suggestedCustomerId) { const c = Number(payload.suggestedCustomerId); if (!isNaN(c)) updatePayload.SuggestedCustomerIdId = c; }
      if (payload.suggestedProjectId) { const p = Number(payload.suggestedProjectId); if (!isNaN(p)) updatePayload.SuggestedProjectIdId = p; }
      if (payload.suggestedDeviceId) { const d = Number(payload.suggestedDeviceId); if (!isNaN(d)) updatePayload.SuggestedDeviceIdId = d; }
      if (payload.suggestedSerial) { const s = Number(payload.suggestedSerial); if (!isNaN(s)) updatePayload.SuggestedSerialId = s; }
      if (payload.sourceReferenceUrl) updatePayload.SourceReferenceUrl = { Url: payload.sourceReferenceUrl, Description: "Reference URL" };
      else updatePayload.SourceReferenceUrl = null;

      await this.commandRepo.updateIntake(sharePointId, updatePayload);
      await this.cleanupBridgeIntake(intake);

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
      this.logRepo.addNotificationLog({ channel: payload.source, status: "Failed", intakeId: id, sourceModule: "Intake", actionType: "Update", idempotencyKey: `Intake-Update-Failed-${id}`, entityKey: `Intake-${id}`, lastError: error.message || String(error) });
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
