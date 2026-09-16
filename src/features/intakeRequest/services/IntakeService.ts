import type {
  IIntakeConvertPayload,
  IIntakeFilter,
  IIntakeIntegrationLog,
  IIntakeNotificationItem,
  IIntakeNotificationSummary,
  IIntakeRejectPayload,
  IIntakeRequest,
  IQuickIntakePayload,
  IIntakeUpdatePayload,
} from "../models/IIntakeRequest";
import { hasCreatedTicket, isActionableIntake } from "../helpers/intakeStatus";
import type {
  IIntakeQueryRepository,
  IIntakeCommandRepository,
  IIntakeAttachmentRepository,
  IIntakeLogRepository,
  IIntakeMessageRepository,
} from "../models/IIntakeRepositories";
import { IntakeConversionService } from "./IntakeConversionService";

export type { IIntakeNotificationSummary };

/** Used when no message repository is wired in (older call sites); Intake history is simply absent. */
const NULL_MESSAGE_REPO: IIntakeMessageRepository = {
  listByIntakeId: async () => [],
  getByIdempotencyKey: async () => undefined,
  findCandidatesByReplyReference: async () => [],
  create: async (input) => ({ id: 0, ...input }),
};

export default class IntakeService {
  private readonly conversionService: IntakeConversionService;

  public constructor(
    private readonly queryRepo: IIntakeQueryRepository,
    private readonly commandRepo: IIntakeCommandRepository,
    private readonly attachmentRepo: IIntakeAttachmentRepository,
    private readonly logRepo: IIntakeLogRepository,
    private readonly messageRepo: IIntakeMessageRepository = NULL_MESSAGE_REPO
  ) {
    this.conversionService = new IntakeConversionService(queryRepo, commandRepo, logRepo);
  }

  public async fetchIntakeRequests(filter?: IIntakeFilter): Promise<readonly IIntakeRequest[]> {
    return this.queryRepo.getIntakeRequests(filter);
  }

  public async getIntakeMessages(intakeId: number): Promise<readonly import("../models/IIntakeRequest").IIntakeMessage[]> {
    return this.messageRepo.listByIntakeId(intakeId);
  }

  public async getIntakeById(id: number): Promise<IIntakeRequest | undefined> {
    const item = await this.queryRepo.getIntakeById(id);
    if (!item) return undefined;
    if (item.recordOrigin === "bridge") return item;
    const [attachments, messages] = await Promise.all([
      this.attachmentRepo.getAttachmentsForIntake(id),
      this.messageRepo.listByIntakeId(id),
    ]);
    return {
      ...item,
      attachments: (attachments.length > 0 ? attachments : item.attachments) as readonly import("../models/IIntakeRequest").IIntakeAttachment[],
      messages: messages.length > 0 ? messages : item.messages,
    };
  }

  private async resolveSharePointIntakeId(id: number, knownItem?: IIntakeRequest): Promise<number> {
    const item = knownItem || (await this.queryRepo.getIntakeById(id));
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
    if (!isActionableIntake(item)) {
      throw new Error(`Yêu cầu tiếp nhận ở trạng thái ${item.status} không thể chuyển đổi.`);
    }
    return item;
  }

  public async getNotificationSummary(preloadedRequests?: readonly IIntakeRequest[]): Promise<IIntakeNotificationSummary> {
    const all = preloadedRequests ?? (await this.queryRepo.getIntakeRequests());
    const pendingItems = all.filter((item) => isActionableIntake(item));
    const activeAlerts: IIntakeNotificationItem[] = [];
    const activeNotifications: IIntakeNotificationItem[] = [];
    const unrepliedNotifications: IIntakeNotificationItem[] = [];

    all.forEach((item) => {
      const code = item.intakeCode || item.requestNumber || `INT-${item.id}`;
      if (isActionableIntake(item) && /critical|high|s1|s2|urgent|svrt-03|svrt-04/i.test(String(item.level || item.severityCode || ""))) {
        activeAlerts.push({
          id: `urgent-${item.id}`,
          intakeId: item.id,
          intakeCode: code,
          source: item.source,
          subject: item.subject,
          receivedAt: item.receivedAt,
          type: "urgent",
          description: `Yêu cầu đã xác nhận tự động từ kênh ${item.source}. Cần xử lý khẩn cấp.`,
          rawItem: item,
        });
      }
      if (isActionableIntake(item)) {
        const missing: string[] = [];
        if (!item.suggestedCustomerId) missing.push("Khách hàng");
        if (!item.suggestedProjectId) missing.push("Dự án");
        if (!item.suggestedDeviceId) missing.push("Thiết bị");
        if (!item.suggestedSerial) missing.push("Số Serial");
        if (missing.length > 0) {
          activeNotifications.push({
            id: `incomplete-${item.id}`,
            intakeId: item.id,
            intakeCode: code,
            source: item.source,
            subject: item.subject,
            receivedAt: item.receivedAt,
            type: "incomplete",
            description: `Chưa xác định: ${missing.join(", ")}.`,
            missingFields: missing,
            rawItem: item,
          });
        }
      }
      if (hasCreatedTicket(item) && !item.isReplied) {
        unrepliedNotifications.push({
          id: `unreplied-${item.id}`,
          intakeId: item.id,
          intakeCode: code,
          source: item.source,
          subject: item.subject,
          receivedAt: item.receivedAt,
          type: "unreplied",
          description: "Đã tạo Ticket nhưng chưa gửi Email phản hồi cho khách.",
          rawItem: item,
        });
      }
    });

    return {
      totalPending: pendingItems.length,
      activeAlerts,
      activeNotifications,
      unrepliedNotifications,
    };
  }

  public async acknowledgeRequest(id: number): Promise<void> {
    try {
      const intake = await this.queryRepo.getIntakeById(id);
      if (!intake) throw new Error("Yêu cầu tiếp nhận không tồn tại.");
      const sharePointId = await this.resolveSharePointIntakeId(id, intake);
      await this.commandRepo.updateIntake(sharePointId, { Status: "Confirmed" });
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
      if (payload.level) severityId = await this.queryRepo.getSeverityIdByLevel(payload.level);

      const createdId = await this.commandRepo.createIntake(payload, severityId);
      if (payload.attachments && payload.attachments.length > 0) {
        const uploadPromises = payload.attachments.map((att) =>
          att.file ? this.attachmentRepo.uploadIntakeAttachment(createdId, att.file, att.fileName) : Promise.resolve()
        );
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
        intakeId: 0,
        sourceModule: "Intake",
        actionType: "Create",
        idempotencyKey: `Intake-Create-Failed-${Date.now()}`,
        entityKey: `Intake-Failed`,
        lastError: error.message || String(error),
      });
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
      if (payload.type === "Duplicate" && payload.masterIntakeId !== undefined) {
        const duplicateOfIntakeId = Number(payload.masterIntakeId);
        if (
          !Number.isSafeInteger(duplicateOfIntakeId)
          || duplicateOfIntakeId <= 0
          || duplicateOfIntakeId === payload.intakeId
        ) {
          throw new Error("Yêu cầu gốc được chọn không hợp lệ.");
        }
        updatePayload.DuplicateOfIntakeId = duplicateOfIntakeId;
      }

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
    const startedAt = Date.now();
    let stage = "load_intake";
    try {
      const intake = await this.queryRepo.getIntakeById(id);
      if (!intake) throw new Error("Yêu cầu tiếp nhận không tồn tại.");
      stage = "resolve_sharepoint_id";
      const sharePointId = await this.resolveSharePointIntakeId(id, intake);
      const updatePayload: Record<string, unknown> = {
        Subject: payload.subject,
        BodyOriginal: payload.content,
        SourceType: payload.source,
        SenderName: payload.senderName,
        SenderEmail: payload.senderEmail || "",
        SenderPhone: payload.senderPhone?.trim() || "",
        Note: payload.note || "",
      };
      const suggestedCustomerId = Number(payload.suggestedCustomerRawId ?? payload.suggestedCustomerId);
      const suggestedProjectId = Number(payload.suggestedProjectRawId ?? payload.suggestedProjectId);
      const suggestedDeviceId = Number(payload.suggestedDeviceId);
      const suggestedSerialId = Number(payload.suggestedSerialRawId ?? payload.suggestedSerial);
      if (Number.isSafeInteger(suggestedCustomerId) && suggestedCustomerId > 0)
        updatePayload.SuggestedCustomerIdId = suggestedCustomerId;
      if (Number.isSafeInteger(suggestedProjectId) && suggestedProjectId > 0)
        updatePayload.SuggestedProjectIdId = suggestedProjectId;
      if (Number.isSafeInteger(suggestedDeviceId) && suggestedDeviceId > 0)
        updatePayload.SuggestedDeviceIdId = suggestedDeviceId;
      if (Number.isSafeInteger(suggestedSerialId) && suggestedSerialId > 0)
        updatePayload.SuggestedSerialId = suggestedSerialId;
      if (payload.sourceReferenceUrl)
        updatePayload.SourceReferenceUrl = { Url: payload.sourceReferenceUrl, Description: "Reference URL" };
      else updatePayload.SourceReferenceUrl = null;

      stage = "update_sharepoint";
      const serialInput = payload.suggestedSerial?.trim() || "";
      console.info(
        JSON.stringify({
          event: "TSS_INTAKE_SUPPLEMENT_SHAREPOINT_WRITE",
          intakeId: id,
          sharePointId,
          payloadFieldNames: Object.keys(updatePayload).sort(),
          lookupIds: {
            customerId: updatePayload.SuggestedCustomerIdId || null,
            projectId: updatePayload.SuggestedProjectIdId || null,
            deviceId: updatePayload.SuggestedDeviceIdId || null,
            serialId: updatePayload.SuggestedSerialId || null,
          },
          serial: {
            provided: Boolean(serialInput),
            isNumeric: Boolean(serialInput) && Number.isFinite(Number(serialInput)),
            omittedFromLookupPayload: Boolean(serialInput) && !updatePayload.SuggestedSerialId,
          },
        })
      );
      await this.commandRepo.updateIntake(sharePointId, updatePayload);
      stage = "cleanup_bridge";
      await this.cleanupBridgeIntake(intake);

      stage = "attachments";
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
      console.info(
        JSON.stringify({
          event: "TSS_INTAKE_SUPPLEMENT_PERSIST_SUCCEEDED",
          intakeId: id,
          sharePointId,
          durationMs: Date.now() - startedAt,
          uploadedAttachmentCount: payload.attachments?.filter((attachment) => Boolean(attachment.file)).length || 0,
          deletedAttachmentCount: payload.deletedAttachmentNames?.length || 0,
        })
      );
    } catch (error: any) {
      console.error(
        JSON.stringify({
          event: "TSS_INTAKE_SUPPLEMENT_PERSIST_FAILED",
          intakeId: id,
          stage,
          durationMs: Date.now() - startedAt,
          errorName: error instanceof Error ? error.name : "UnknownError",
          errorMessage: error instanceof Error ? error.message : String(error),
        })
      );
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
