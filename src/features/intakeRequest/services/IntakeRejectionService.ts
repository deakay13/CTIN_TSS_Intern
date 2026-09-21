import type { IIntakeEmailExclusionGateway } from "../contracts/IIntakeEmailExclusionGateway";
import { isActionableIntake } from "../helpers/intakeStatus";
import type {
  IIntakeBulkRejectInput,
  IIntakeBulkRejectResult,
  IIntakeRejectPayload,
  IIntakeRequest,
} from "../models/IIntakeRequest";
import type {
  IIntakeCommandRepository,
  IIntakeLogRepository,
  IIntakeQueryRepository,
} from "../models/IIntakeRepositories";

export class IntakeRejectionService {
  public constructor(
    private readonly queryRepo: IIntakeQueryRepository,
    private readonly commandRepo: IIntakeCommandRepository,
    private readonly logRepo: IIntakeLogRepository,
  ) {}

  public async rejectIntakeRequest(payload: IIntakeRejectPayload): Promise<void> {
    const intake = await this.queryRepo.getIntakeById(payload.intakeId);
    await this.rejectKnown(payload, intake);
  }

  public async rejectIntakeRequests(
    input: IIntakeBulkRejectInput,
    exclusionGateway: IIntakeEmailExclusionGateway,
  ): Promise<IIntakeBulkRejectResult> {
    const reason = input.reason.trim();
    if (!reason) throw new Error("Vui lòng nhập lý do từ chối.");
    const ids = Array.from(
      new Set(input.intakeIds.filter((id) => Number.isSafeInteger(id) && id !== 0)),
    );
    if (ids.length === 0) throw new Error("Vui lòng chọn ít nhất một yêu cầu.");

    const items = await this.queryRepo.getIntakesByIds(ids);
    const itemById = new Map(items.map((item) => [item.id, item]));
    const matches = await exclusionGateway.matchCandidates(
      items.map((item) => ({ id: item.id, senderEmail: item.senderEmail })),
    );
    const matchedIds = new Set(matches.map((match) => match.intakeId));
    const succeededIds: number[] = [];
    const failures: Array<{ intakeId: number; message: string }> = [];

    for (const intakeId of ids) {
      const item = itemById.get(intakeId);
      if (!item) {
        failures.push({ intakeId, message: "Yêu cầu không còn tồn tại." });
        continue;
      }
      if (!isActionableIntake(item)) {
        failures.push({ intakeId, message: "Yêu cầu không còn ở trạng thái có thể từ chối." });
        continue;
      }
      if (!matchedIds.has(intakeId)) {
        failures.push({ intakeId, message: "Người gửi không còn khớp quy tắc đang hoạt động." });
        continue;
      }
      try {
        await this.rejectKnown(
          { intakeId, type: "Reject", reason, note: reason },
          item,
        );
        succeededIds.push(intakeId);
      } catch (error) {
        failures.push({
          intakeId,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }

    return { requestedCount: ids.length, succeededIds, failures };
  }

  private async rejectKnown(
    payload: IIntakeRejectPayload,
    intake?: IIntakeRequest,
  ): Promise<void> {
    if (!payload.reason.trim()) {
      throw new Error("Vui lòng nhập lý do từ chối hoặc chọn phiếu trùng lặp.");
    }
    try {
      if (!intake) throw new Error("Yêu cầu tiếp nhận không tồn tại.");
      if (payload.type === "Reject" && !isActionableIntake(intake)) {
        throw new Error("Yêu cầu tiếp nhận không còn ở trạng thái có thể từ chối.");
      }
      const sharePointId = intake.recordOrigin === "bridge"
        ? await this.commandRepo.ensureSharePointIntake(intake)
        : intake.id;
      const updatePayload: Record<string, unknown> = {
        Status: payload.type === "Duplicate" ? "Duplicate" : "Rejected",
        RejectionReason: payload.reasonCode || payload.reason,
        RejectExplanation: payload.note || payload.reason,
      };
      if (payload.note) updatePayload.Note = payload.note;
      if (payload.type === "Duplicate" && payload.masterIntakeId !== undefined) {
        const masterId = Number(payload.masterIntakeId);
        if (!Number.isSafeInteger(masterId) || masterId <= 0 || masterId === payload.intakeId) {
          throw new Error("Yêu cầu gốc được chọn không hợp lệ.");
        }
        updatePayload.DuplicateOfIntakeId = masterId;
      }

      await this.commandRepo.updateIntake(sharePointId, updatePayload);
      if (intake.recordOrigin === "bridge") {
        try {
          await this.queryRepo.removeBridgeIntake?.(intake);
        } catch (error) {
          console.warn("[IntakeRejectionService] Không thể xóa Intake bridge sau khi lưu SharePoint.", error);
        }
      }
      void this.logRepo.addNotificationLog({
        status: "Success",
        intakeId: sharePointId,
        sourceModule: "Intake",
        actionType: "Reject",
        idempotencyKey: `Intake-Reject-${payload.intakeId}`,
        entityKey: `Intake-${payload.intakeId}`,
      });
    } catch (error) {
      void this.logRepo.addNotificationLog({
        status: "Failed",
        intakeId: payload.intakeId,
        sourceModule: "Intake",
        actionType: "Reject",
        idempotencyKey: `Intake-Reject-Failed-${payload.intakeId}`,
        entityKey: `Intake-${payload.intakeId}`,
        lastError: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }
}
