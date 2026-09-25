import type ListRepository from "@core/repositories/ListRepository";
import { ENV_TSS_INTAKE_REQUESTS_LIST_TITLE } from "@config/EnvConfig";
import type { IIntakeRequest, IQuickIntakePayload } from "../models/IIntakeRequest";
import type { IIntakeCommandRepository } from "../models/IIntakeRepositories";

export class IntakeCommandRepository implements IIntakeCommandRepository {
  public constructor(
    private readonly repo: ListRepository
  ) {}

  public async createIntake(payload: IQuickIntakePayload, severityId?: number): Promise<number> {
    const tempCode = `INT-${new Date().getFullYear()}-TMP-${String(Date.now()).slice(-5)}`;
    const defaultSenderEmail = payload.source === "Telegram" ? "" : "hotline@ctin.vn";
    const senderEmail = (payload.senderEmail || defaultSenderEmail).trim();
    
    const payloadToSave: Record<string, unknown> = {
      IntakeCode: tempCode,
      SourceType: payload.source,
      SenderName: payload.senderName.trim(),
      SenderEmail: senderEmail,
      SenderPhone: payload.senderPhone?.trim() || "",
      Subject: payload.subject.trim(),
      BodyOriginal: payload.content.trim(),
      ReceivedAt: payload.receivedAt || new Date().toISOString(),
      Status: "Confirmed",
      IsReply: false,
    };
    
    const suggestedCustomerId = Number(payload.suggestedCustomerRawId);
    if (Number.isSafeInteger(suggestedCustomerId) && suggestedCustomerId > 0) {
      payloadToSave.SuggestedCustomerIdId = suggestedCustomerId;
    }
    const suggestedProjectId = Number(payload.suggestedProjectRawId);
    if (Number.isSafeInteger(suggestedProjectId) && suggestedProjectId > 0) {
      payloadToSave.SuggestedProjectIdId = suggestedProjectId;
    }
    if (payload.sourceMessageId?.trim()) payloadToSave.SourceMessageId = payload.sourceMessageId.trim();
    if (payload.contentHash?.trim()) payloadToSave.ContentHash = payload.contentHash.trim();
    const suggestedSerialId = Number(payload.suggestedSerialRawId);
    if (Number.isSafeInteger(suggestedSerialId) && suggestedSerialId > 0) {
      payloadToSave.SuggestedSerialId = suggestedSerialId;
    }
    if (payload.suggestedDeviceId) {
      const deviceId = Number(payload.suggestedDeviceId);
      if (!isNaN(deviceId)) payloadToSave.SuggestedDeviceIdId = deviceId;
    }
    if (payload.sourceReferenceUrl?.trim()) {
      payloadToSave.SourceReferenceUrl = { Url: payload.sourceReferenceUrl.trim(), Description: "Reference URL" };
    }
    // SeverityIdId is intentionally omitted because it is not present in the
    // live TSS_IntakeRequests SharePoint schema.
    
    try {
      const result = await this.repo.addItem<{ Id?: number; ID?: number }>(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, payloadToSave);
      const createdId = Number(result?.Id || result?.ID);
      if (!createdId || isNaN(createdId)) throw new Error("SharePoint did not return a valid ID");
      
      const finalCode = `INT-${new Date().getFullYear()}-${createdId}`;
      await this.repo.updateItem(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, createdId, { IntakeCode: finalCode });
      
      return createdId;
    } catch (err) {
      console.error("[IntakeCommand] Exception writing quick intake to SharePoint:", err);
      throw new Error(`Lỗi lưu danh sách SharePoint [${ENV_TSS_INTAKE_REQUESTS_LIST_TITLE}]: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  public async ensureSharePointIntake(intake: IIntakeRequest): Promise<number> {
    if (intake.recordOrigin !== "bridge") return intake.id;

    const sourceMessageId = String(intake.sourceMessageId || "").trim();
    if (sourceMessageId) {
      const escaped = sourceMessageId.replace(/'/g, "''");
      const existing = await this.repo.getItems<{ Id?: number; ID?: number }>(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, {
        filter: `SourceMessageId eq '${escaped}'`,
        select: ["Id"],
        top: 1,
      });
      const existingId = Number(existing.items?.[0]?.Id || existing.items?.[0]?.ID);
      if (Number.isSafeInteger(existingId) && existingId > 0) return existingId;
    }

    const temporaryCode = `INT-${new Date().getFullYear()}-TMP-${String(Date.now()).slice(-8)}`;
    const fields: Record<string, unknown> = {
      IntakeCode: temporaryCode,
      SourceType: intake.source,
      SenderName: String(intake.senderName || "").trim(),
      SenderEmail: String(intake.senderEmail || "").trim(),
      Subject: String(intake.subject || "").trim(),
      BodyOriginal: String(intake.bodyOriginal || intake.content || "").trim(),
      ReceivedAt: intake.receivedAt || new Date().toISOString(),
      Status: intake.status === "New" || intake.status === "InReview"
        ? "Confirmed"
        : intake.status || "Confirmed",
    };
    if (sourceMessageId) fields.SourceMessageId = sourceMessageId;
    if (intake.contentHash) fields.ContentHash = intake.contentHash;
    if (intake.note) fields.Note = intake.note;
    if (intake.emailCcRecipients !== undefined) {
      fields.CcRecipientsJson = JSON.stringify(intake.emailCcRecipients);
    }
    if (intake.emailToRecipients !== undefined) {
      fields.ToRecipientsJson = JSON.stringify(intake.emailToRecipients);
    }
    if (intake.suggestedCustomerRawId) fields.SuggestedCustomerIdId = intake.suggestedCustomerRawId;
    if (intake.suggestedProjectRawId) fields.SuggestedProjectIdId = intake.suggestedProjectRawId;
    if (intake.suggestedDeviceRawId) fields.SuggestedDeviceIdId = intake.suggestedDeviceRawId;
    if (intake.suggestedSerialRawId) fields.SuggestedSerialId = intake.suggestedSerialRawId;
    if (intake.sourceReferenceUrl) {
      fields.SourceReferenceUrl = { Url: intake.sourceReferenceUrl, Description: "Reference URL" };
    }

    const result = await this.repo.addItem<{ Id?: number; ID?: number }>(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, fields);
    const sharePointId = Number(result?.Id || result?.ID);
    if (!Number.isSafeInteger(sharePointId) || sharePointId <= 0) throw new Error("SharePoint did not return a valid Intake ID");
    await this.repo.updateItem(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, sharePointId, {
      IntakeCode: `INT-${new Date().getFullYear()}-${sharePointId}`,
    });
    return sharePointId;
  }

  public async updateIntake(id: number, payload: Partial<Record<string, unknown>>): Promise<void> {
    try {
      await this.repo.updateItem(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, id, payload);
    } catch (err) {
      console.error(JSON.stringify({
        event: "TSS_INTAKE_SHAREPOINT_UPDATE_FAILED",
        intakeId: id,
        listTitle: ENV_TSS_INTAKE_REQUESTS_LIST_TITLE,
        payloadFieldNames: Object.keys(payload).sort(),
        lookupIds: {
          customerId: payload.SuggestedCustomerIdId || null,
          projectId: payload.SuggestedProjectIdId || null,
          deviceId: payload.SuggestedDeviceIdId || null,
          serialId: payload.SuggestedSerialId || null,
        },
        errorName: err instanceof Error ? err.name : "UnknownError",
        errorMessage: err instanceof Error ? err.message : String(err),
      }));
      throw new Error(`Lỗi cập nhật SharePoint: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

