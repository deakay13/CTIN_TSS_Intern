import { IIntakeQueryRepository, IIntakeCommandRepository, IIntakeLogRepository } from "../models/IIntakeRepositories";
import type { IIntakeConvertPayload, IIntakeRequest } from "../models/IIntakeRequest";

export class IntakeConversionService {
  constructor(
    private queryRepo: IIntakeQueryRepository,
    private commandRepo: IIntakeCommandRepository,
    private logRepo: IIntakeLogRepository
  ) {}

  private async resolveSharePointIntakeId(id: number, knownItem?: IIntakeRequest): Promise<number> {
    const item = knownItem || await this.queryRepo.getIntakeById(id);
    if (!item) throw new Error("Yêu cầu tiếp nhận không tồn tại.");
    return item.recordOrigin === "bridge" ? this.commandRepo.ensureSharePointIntake(item) : item.id;
  }

  public async convertIntakeToTicket(payload: IIntakeConvertPayload): Promise<void> {
    const intake = await this.queryRepo.getIntakeById(payload.intakeId);
    if (!intake) throw new Error("Yêu cầu không tồn tại.");
    if (!intake.subject?.trim() || !intake.content?.trim() || !intake.source?.trim() || !intake.senderName?.trim()) {
      throw new Error("Vui lòng bổ sung đầy đủ Tóm tắt, Mô tả, Kênh tiếp nhận và Tên người yêu cầu trước khi chuyển đổi.");
    }
    try {
      const sharePointId = await this.resolveSharePointIntakeId(payload.intakeId, intake);
      const updatePayload: Record<string, unknown> = { Status: "Confirmed", IsReply: false };
      if (payload.confirmedTicketId) updatePayload.ConfirmedTicketIdId = payload.confirmedTicketId;
      if (payload.note) updatePayload.Note = payload.note;
      
      await this.commandRepo.updateIntake(sharePointId, updatePayload);
      try {
        await this.queryRepo.removeBridgeIntake?.(intake);
      } catch (error) {
        console.warn("[IntakeConversionService] Không thể xóa Intake bridge sau khi đã lưu SharePoint; giữ lại để retry.", error);
      }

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
}
