import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { SPHttpClient } from "@microsoft/sp-http";
import type ListRepository from "@core/repositories/ListRepository";
import { ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import type {
  IIntakeConvertPayload,
  IIntakeRejectPayload,
  IIntakeRequest,
  IQuickIntakePayload,
} from "../models/IIntakeRequest";

export class IntakeCommandRepository {
  public constructor(
    private readonly repo: ListRepository,
    private readonly context: WebPartContext | undefined,
    private readonly localState: IIntakeRequest[]
  ) {}

  public async acknowledgeIntake(id: number): Promise<void> {
    const target = this.localState.find((item) => item.id === id);
    let originalState: Partial<import("../models/IIntakeRequest").IIntakeRequest> | undefined;
    if (target) {
      originalState = { status: target.status };
      target.status = "InReview";
    }
    if (this.context && this.context.spHttpClient) {
      try {
        await this.repo.updateItem(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, id, { Status: "InReview" });
      } catch (err) {
        if (target && originalState) {
          Object.assign(target, originalState);
        }
        throw new Error(`Lỗi cập nhật trạng thái SharePoint (Acknowledge): ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  public async updateIntakeRequest(id: number, payload: import("../models/IIntakeRequest").IIntakeUpdatePayload): Promise<void> {
    const target = this.localState.find((item) => item.id === id);
    let originalState: Partial<import("../models/IIntakeRequest").IIntakeRequest> | undefined;
    if (target) {
      originalState = {
        subject: target.subject,
        content: target.content,
        source: target.source,
        sourceType: target.sourceType,
        severity: target.severity,
        senderName: target.senderName,
        senderEmail: target.senderEmail,
        sourceReferenceUrl: target.sourceReferenceUrl,
        note: target.note,
        notes: target.notes,
      };
      target.subject = payload.subject;
      target.content = payload.content;
      target.source = payload.source;
      target.sourceType = payload.source;
      target.severity = payload.severity;
      target.senderName = payload.senderName;
      target.senderEmail = payload.senderEmail || "";
      target.sourceReferenceUrl = payload.sourceReferenceUrl;
      target.note = payload.note;
      target.notes = payload.note;
    }
    if (this.context && this.context.spHttpClient) {
      try {
        let severityId: number | undefined = undefined;
        try {
          const sevListRes = await this.repo.getItems<Record<string, unknown>>("TSS_Severity", { top: 20 });
          if (sevListRes && sevListRes.items) {
            const targetSevStr = (payload.severity || "Medium").toLowerCase();
            const matched = sevListRes.items.find((item) => {
              const code = String(item.SeverityCode || "").toLowerCase();
              const lvl = String(item.Level || item.SeverityName || item.Title || "").toLowerCase();
              return lvl.includes(targetSevStr) || code.includes(targetSevStr);
            });
            if (matched && matched.Id) severityId = Number(matched.Id);
          }
        } catch (e) {
          console.warn("[IntakeCommand] Could not resolve severity ID for update", e);
        }
        const updatePayload: Record<string, unknown> = {
          Subject: payload.subject,
          BodyOriginal: payload.content,
          SourceType: payload.source,
          SenderName: payload.senderName,
          SenderEmail: payload.senderEmail || "",
          Note: payload.note || "",
        };
        if (severityId !== undefined) updatePayload.SeverityIdId = severityId;
        if (payload.sourceReferenceUrl) {
          updatePayload.SourceReferenceUrl = { Url: payload.sourceReferenceUrl, Description: "Reference URL" };
        } else {
          updatePayload.SourceReferenceUrl = null;
        }
        await this.repo.updateItem(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, id, updatePayload);
      } catch (err) {
        console.error(`[IntakeCommand] Exception updating intake ${id} on SharePoint:`, err);
        if (target && originalState) {
          Object.assign(target, originalState);
        }
        throw new Error(`Lỗi cập nhật SharePoint: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  public async submitQuickIntake(payload: IQuickIntakePayload): Promise<IIntakeRequest> {
    const timestampSuffix = String(Date.now()).slice(-5);
    const intakeCode = `INT-${new Date().getFullYear()}-${timestampSuffix}`;
    const defaultSenderEmail = "hotline@ctin.vn";
    const senderEmail = (payload.senderEmail || defaultSenderEmail).trim();
    if (payload.sourceMessageId) {
      const isDuplicate = this.localState.some((req) => req.sourceMessageId?.toLowerCase() === payload.sourceMessageId!.toLowerCase());
      if (isDuplicate) throw new Error(`Đã tồn tại phiếu Tiếp nhận với SourceMessageId: ${payload.sourceMessageId}`);
    }
    const newItem: IIntakeRequest = {
      id: Date.now(),
      intakeCode,
      requestNumber: intakeCode,
      sourceType: payload.source,
      source: payload.source,
      senderName: payload.senderName.trim(),
      senderEmail,
      subject: payload.subject.trim(),
      bodyOriginal: payload.content.trim(),
      content: payload.content.trim(),
      receivedAt: new Date().toISOString(),
      severity: payload.severity || "Medium",
      status: "New",
      sourceMessageId: payload.sourceMessageId,
      suggestedSerial: payload.suggestedSerial,
      sourceReferenceUrl: payload.sourceReferenceUrl,
      attachments: payload.attachments ? payload.attachments.map((att, idx) => ({ id: idx + 1, fileName: att.fileName, fileUrl: att.fileUrl, imageUrl: att.isImage ? att.fileUrl : undefined })) : [],
      alerts: payload.source === "Hotline" ? ["Ghi nhận cuộc gọi Hotline trực tiếp."] : [],
    };
    this.localState.unshift(newItem); // Unshift directly on the shared reference
    if (this.context && this.context.spHttpClient && this.context.pageContext) {
      try {
        let severityId: number | undefined = undefined;
        try {
          const sevListRes = await this.repo.getItems<Record<string, unknown>>("TSS_Severity", { top: 20 });
          if (sevListRes && sevListRes.items) {
            const targetSevStr = (payload.severity || "Medium").toLowerCase();
            const matched = sevListRes.items.find((item) => {
              const code = String(item.SeverityCode || "").toLowerCase();
              const lvl = String(item.Level || item.SeverityName || item.Title || "").toLowerCase();
              return lvl.includes(targetSevStr) || code.includes(targetSevStr);
            });
            if (matched && matched.Id) severityId = Number(matched.Id);
          }
        } catch (e) {
          console.warn("[IntakeCommand] Could not resolve severity ID", e);
        }
        const payloadToSave: Record<string, unknown> = {
          IntakeCode: intakeCode,
          SourceType: payload.source,
          SenderName: payload.senderName.trim(),
          SenderEmail: senderEmail,
          Subject: payload.subject.trim(),
          BodyOriginal: payload.content.trim(),
          ReceivedAt: new Date().toISOString(),
          Status: "New",
        };
        if (severityId !== undefined) payloadToSave.SeverityIdId = severityId;
        if (payload.sourceMessageId?.trim()) payloadToSave.SourceMessageId = payload.sourceMessageId.trim();
        if (payload.suggestedSerial?.trim()) {
          const serialId = Number(payload.suggestedSerial.trim());
          if (!isNaN(serialId)) payloadToSave.SuggestedSerialId = serialId;
        }
        if (payload.sourceReferenceUrl?.trim()) {
          payloadToSave.SourceReferenceUrl = { Url: payload.sourceReferenceUrl.trim(), Description: "Reference URL" };
        }
        const result = await this.repo.addItem<{ Id?: number; ID?: number }>(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, payloadToSave);
        const createdId = Number(result?.Id || result?.ID);
        if (createdId && !isNaN(createdId)) {
          const generatedCode = `INT-2026-${String(createdId).padStart(4, "0")}`;
          newItem.id = createdId;
          newItem.intakeCode = generatedCode;
          newItem.requestNumber = generatedCode;
          if (payload.attachments && payload.attachments.length > 0) {
            const uploadPromises = payload.attachments.map(async (att) => {
              if (att.file && this.context && this.context.spHttpClient) {
                try {
                  const fileBuffer = await att.file.arrayBuffer();
                  const siteUrl = ENV_TSS_TARGET_SITE_URL || this.context.pageContext.web.absoluteUrl;
                  const uploadEndpoint = `${siteUrl}/_api/web/lists/getByTitle('${ENV_TSS_INTAKE_REQUESTS_LIST_TITLE}')/items(${createdId})/AttachmentFiles/add(FileName='${encodeURIComponent(att.fileName)}')`;
                  const uploadRes = await this.context.spHttpClient.post(uploadEndpoint, SPHttpClient.configurations.v1, {
                    body: fileBuffer,
                    headers: { "Accept": "application/json;odata=nometadata", "Content-Type": "application/octet-stream" }
                  });
                  if (!uploadRes.ok) console.warn(`[IntakeCommand] Failed to attach file ${att.fileName} to item ${createdId}.`);
                } catch (upErr) {
                  console.warn(`[IntakeCommand] Exception attaching file ${att.fileName}:`, upErr);
                }
              }
            });
            await Promise.all(uploadPromises);
          }
        }
      } catch (err) {
        const idx = this.localState.findIndex((req) => req.id === newItem.id);
        if (idx !== -1) {
          this.localState.splice(idx, 1);
        }
        console.error("[IntakeCommand] Exception writing quick intake to SharePoint:", err);
        throw new Error(`Lỗi lưu danh sách SharePoint [${ENV_TSS_INTAKE_REQUESTS_LIST_TITLE}]: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    return newItem;
  }

  public async convertIntakeToTicket(payload: IIntakeConvertPayload): Promise<void> {
    const target = this.localState.find((item) => item.id === payload.intakeId);
    let originalState: Partial<import("../models/IIntakeRequest").IIntakeRequest> | undefined;
    if (target) {
      originalState = { status: target.status, convertedTicketId: target.convertedTicketId };
      target.status = "Confirmed";
      target.convertedTicketId = `TK-2026-${String(payload.intakeId).padStart(3, "0")}`;
    }
    if (this.context && this.context.spHttpClient) {
      try {
        const updatePayload: Record<string, unknown> = { Status: "Confirmed" };
        if (payload.confirmedTicketId) updatePayload.ConfirmedTicketIdId = payload.confirmedTicketId;
        if (payload.note) updatePayload.Note = payload.note;
        await this.repo.updateItem(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, payload.intakeId, updatePayload);
      } catch (err) {
        console.error(`[IntakeCommand] Exception converting intake ${payload.intakeId} on SharePoint:`, err);
        if (target && originalState) {
          Object.assign(target, originalState);
        }
        throw new Error(`Lỗi cập nhật SharePoint: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  public async autoConvertIntake(payload: IIntakeConvertPayload): Promise<void> {
    const target = this.localState.find((item) => item.id === payload.intakeId);
    let originalState: Partial<import("../models/IIntakeRequest").IIntakeRequest> | undefined;
    if (target) {
      originalState = { status: target.status, alerts: target.alerts ? [...target.alerts] : undefined };
      target.status = "InReview";
      target.alerts = [...(target.alerts || []), "Thiếu Category hoặc Assignee khi Auto-Convert. Đã tự động chuyển về trạng thái InReview để xử lý thủ công."];
    }
    if (this.context && this.context.spHttpClient) {
      try {
        await this.repo.updateItem(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, payload.intakeId, { Status: "InReview" });
      } catch (err) {
        console.error(`[IntakeCommand] Exception marking intake ${payload.intakeId} as InReview:`, err);
        if (target && originalState) {
          Object.assign(target, originalState);
        }
        throw new Error(`Lỗi cập nhật SharePoint: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  public async rejectIntakeRequest(payload: IIntakeRejectPayload): Promise<void> {
    const newStatus = payload.type === "Duplicate" ? "Duplicate" : "Rejected";
    const target = this.localState.find((item) => item.id === payload.intakeId);
    let originalState: Partial<import("../models/IIntakeRequest").IIntakeRequest> | undefined;
    if (target) {
      originalState = { status: target.status, rejectionReason: target.rejectionReason, rejectReason: target.rejectReason, masterTicketNumber: target.masterTicketNumber };
      target.status = newStatus;
      target.rejectionReason = payload.reason;
      target.rejectReason = payload.reason;
      if (payload.masterTicketNumber) target.masterTicketNumber = payload.masterTicketNumber;
    }
    if (this.context && this.context.spHttpClient) {
      try {
        await this.repo.updateItem(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, payload.intakeId, { Status: newStatus, RejectionReason: payload.reason });
      } catch (err) {
        console.error(`[IntakeCommand] Exception rejecting intake ${payload.intakeId} on SharePoint:`, err);
        if (target && originalState) {
          Object.assign(target, originalState);
        }
        throw new Error(`Lỗi cập nhật SharePoint: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  public async markIntakeAsTicketCreated(intakeId: number, ticketId: number): Promise<void> {
    const target = this.localState.find((item) => item.id === intakeId);
    let originalState: Partial<import("../models/IIntakeRequest").IIntakeRequest> | undefined;
    if (target) {
      originalState = { status: target.status, convertedTicketId: target.convertedTicketId, confirmedTicketId: target.confirmedTicketId };
      target.status = "Confirmed";
      target.convertedTicketId = `TK-2026-${String(ticketId).padStart(3, "0")}`;
      target.confirmedTicketId = ticketId;
    }
    if (this.context && this.context.spHttpClient) {
      try {
        await this.repo.updateItem(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, intakeId, { Status: "Confirmed", ConfirmedTicketIdId: ticketId });
      } catch (err) {
        console.error(`[IntakeCommand] Exception marking intake ${intakeId} as converted:`, err);
        if (target && originalState) {
          Object.assign(target, originalState);
        }
        throw new Error(`Lỗi cập nhật trạng thái Intake trên SharePoint: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }
}
