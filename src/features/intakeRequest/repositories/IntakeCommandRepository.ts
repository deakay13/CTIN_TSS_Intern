import type ListRepository from "@core/repositories/ListRepository";
import { ENV_TSS_INTAKE_REQUESTS_LIST_TITLE } from "@config/EnvConfig";
import type { IQuickIntakePayload } from "../models/IIntakeRequest";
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
      Subject: payload.subject.trim(),
      BodyOriginal: payload.content.trim(),
      ReceivedAt: payload.receivedAt || new Date().toISOString(),
      Status: "New",
    };
    
    if (payload.suggestedCustomerId) {
      const custId = Number(payload.suggestedCustomerId);
      if (!isNaN(custId)) payloadToSave.SuggestedCustomerIdId = custId;
    }
    if (payload.suggestedProjectId) {
      const projId = Number(payload.suggestedProjectId);
      if (!isNaN(projId)) payloadToSave.SuggestedProjectIdId = projId;
    }
    if (payload.sourceMessageId?.trim()) payloadToSave.SourceMessageId = payload.sourceMessageId.trim();
    if (payload.requestType?.trim()) payloadToSave.RequestType = payload.requestType.trim();
    if (payload.contentHash?.trim()) payloadToSave.ContentHash = payload.contentHash.trim();
    if (payload.suggestedSerial?.trim()) {
      const serialId = Number(payload.suggestedSerial.trim());
      if (!isNaN(serialId)) payloadToSave.SuggestedSerialId = serialId;
    }
    if (payload.suggestedDeviceId) {
      const deviceId = Number(payload.suggestedDeviceId);
      if (!isNaN(deviceId)) payloadToSave.SuggestedDeviceIdId = deviceId;
    }
    if (payload.sourceReferenceUrl?.trim()) {
      payloadToSave.SourceReferenceUrl = { Url: payload.sourceReferenceUrl.trim(), Description: "Reference URL" };
    }
    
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

  public async updateIntake(id: number, payload: Partial<Record<string, unknown>>): Promise<void> {
    try {
      await this.repo.updateItem(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, id, payload);
    } catch (err) {
      console.error(`[IntakeCommand] Exception updating intake ${id} on SharePoint:`, err);
      throw new Error(`Lỗi cập nhật SharePoint: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

