import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { SPHttpClient } from "@microsoft/sp-http";

import {
  ENV_TSS_INTAKE_REQUESTS_LIST_TITLE,
  ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_OPERATIONS_MAILBOX,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import type { TicketSeverity, TicketSource } from "@features/supportCore";
import type {
  IIntakeAttachment,
  IIntakeConvertPayload,
  IIntakeFilter,
  IIntakeRejectPayload,
  IIntakeRequest,
  IntakeRequestStatus,
  IQuickIntakePayload,
} from "../models/IIntakeRequest";
import type { IIntakeRequestRepository } from "../models/IIntakeRepositories";

export const MOCK_INTAKE_REQUESTS: readonly IIntakeRequest[] = [];

import { ENV_TSS_DATA_SOURCE } from "@config/EnvConfig";

export class IntakeRequestRepository extends ListRepository implements IIntakeRequestRepository {
  private isMockMode: boolean = String(ENV_TSS_DATA_SOURCE).toLowerCase() === "mock";
  private localState: IIntakeRequest[] = String(ENV_TSS_DATA_SOURCE).toLowerCase() === "mock" ? [...MOCK_INTAKE_REQUESTS] : [];

  public getLocalState() {
    return this.localState;
  }

  public constructor(context?: WebPartContext) {
    super(context || ({} as WebPartContext), ENV_TSS_TARGET_SITE_URL);
  }

  public async getIntakeRequests(filter?: IIntakeFilter): Promise<readonly IIntakeRequest[]> {
    if (!this.context || !this.context.spHttpClient) {
      return this.filterLocalRequests(filter);
    }

    let items: Record<string, unknown>[] = [];
    const severityLookupMap: Record<string, { code?: string; level?: string }> = {};

    try {
      // Pre-fetch TSS_Severity table to map any lookup ID or SeverityCode dynamically
      const sevListRes = await this.getItems<Record<string, unknown>>("TSS_Severity", { top: 100 });
      if (sevListRes && sevListRes.items) {
        for (const sItem of sevListRes.items) {
          const sId = sItem.Id !== undefined && sItem.Id !== null ? String(sItem.Id) : "";
          const sCode = String(sItem.SeverityCode || sItem.Title || "").trim();
          const sLevel = String(sItem.Level || sItem.SeverityName || sItem.Title || "").trim();
          if (sId) severityLookupMap[sId] = { code: sCode, level: sLevel };
          if (sCode) severityLookupMap[sCode] = { code: sCode, level: sLevel };
        }
      }
    } catch (sevErr) {
      console.warn("[IntakeRepository] Unable to pre-fetch TSS_Severity list:", sevErr);
    }

    try {
      const queryOptions: import("@core/models/IListQuery").IListQueryOptions = {
        top: 100,
        select: ["*", "ConfirmedTicketId/Id", "ConfirmedTicketId/Title", "ConfirmedTicketId/TicketCode"],
        expand: ["ConfirmedTicketId"]
      };
      if (filter && filter.id) {
        queryOptions.filter = `Id eq ${filter.id}`;
      }
      const queryResult = await this.getItems<Record<string, unknown>>(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, queryOptions);
      items = queryResult.items || [];
    } catch (err) {
      console.error("[IntakeRepository] Error fetching TSS_IntakeRequests from SharePoint:", err);
      return this.filterLocalRequests(filter);
    }

    const sanitizeText = (raw?: unknown): string => {
      if (raw === null || raw === undefined) return "";
      return String(raw)
        .replace(/<[^>]*>/g, " ")
        .replace(/&nbsp;/gi, " ")
        .replace(/&#58;/g, ":")
        .replace(/&#35;/g, "#")
        .replace(/&#39;/g, "'")
        .replace(/&#34;/g, '"')
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/\s+/g, " ")
        .trim();
    };

    const normalizeStatus = (raw?: unknown): IntakeRequestStatus => {
      if (!raw) return "New";
      const str = String(raw).trim();
      if (/confirmed|confirm|converted|ticket|confirmticket/i.test(str)) return "Confirmed";
      if (/inreview|in_review|processing|acknowledged|đang xem xét|đang xử lý/i.test(str)) return "InReview";
      if (/reject|rejected|từ chối/i.test(str)) return "Rejected";
      if (/duplicate|duplicated|trùng lặp/i.test(str)) return "Duplicate";
      if (/completed|hoàn tất/i.test(str)) return "Completed";
      if (/archived|lưu trữ/i.test(str)) return "Archived";
      return "New";
    };

    const getSeverityVal = (rawItem: Record<string, unknown>): TicketSeverity => {
      const candidateStrings: string[] = [];

      const extractStrings = (val: unknown): void => {
        if (val === null || val === undefined) return;
        if (typeof val === "object") {
          const obj = val as Record<string, unknown>;
          if (obj.Level) candidateStrings.push(String(obj.Level).trim());
          if (obj.SeverityLevel) candidateStrings.push(String(obj.SeverityLevel).trim());
          if (obj.SeverityName) candidateStrings.push(String(obj.SeverityName).trim());
          if (obj.SeverityCode) candidateStrings.push(String(obj.SeverityCode).trim());
          if (obj.Title) candidateStrings.push(String(obj.Title).trim());
          if (obj.Severity) candidateStrings.push(String(obj.Severity).trim());
          if (obj.Value) candidateStrings.push(String(obj.Value).trim());
          if (obj.LookupValue) candidateStrings.push(String(obj.LookupValue).trim());
          if (obj.Id !== undefined && obj.Id !== null) candidateStrings.push(String(obj.Id).trim());
        } else {
          const str = String(val).trim();
          if (str) candidateStrings.push(str);
        }
      };

      extractStrings(rawItem.SeverityId);
      extractStrings(rawItem.Severity);

      for (const key of Object.keys(rawItem)) {
        if (/severity/i.test(key)) {
          extractStrings(rawItem[key]);
        }
      }

      const allText = candidateStrings.join(" | ");

      // 1. Text labels (Critical, High, Medium, Low)
      if (/critical|khẩn cấp/i.test(allText)) return "Critical";
      if (/high|cao/i.test(allText)) return "High";
      if (/medium|trung bình/i.test(allText)) return "Medium";
      if (/low|thấp/i.test(allText)) return "Low";

      // 2. Exact codes (SVRT-04=Critical, SVRT-03=High, SVRT-02=Medium, SVRT-01=Low)
      if (/SVRT-04|SVRT4/i.test(allText)) return "Critical";
      if (/SVRT-03|SVRT3/i.test(allText)) return "High";
      if (/SVRT-02|SVRT2/i.test(allText)) return "Medium";
      if (/SVRT-01|SVRT1/i.test(allText)) return "Low";

      // 3. Exact IDs from TSS_Severity table (Row 4=Critical, Row 3=High, Row 1=Medium, Row 2=Low)
      for (const str of candidateStrings) {
        if (str === "4" || str.endsWith("-04") || str.endsWith("-4")) return "Critical";
        if (str === "3" || str.endsWith("-03") || str.endsWith("-3")) return "High";
        if (str === "1" || str.endsWith("-02") || str.endsWith("-2")) return "Medium";
        if (str === "2" || str.endsWith("-01") || str.endsWith("-1")) return "Low";
      }

      return "Medium";
    };

    const valStrEndsWithOne = (s: string): boolean => s === "1" || s.endsWith("-01") || s.endsWith("-1");

    const mapped: IIntakeRequest[] = items.map((item, idx) => {
      const severityObj = item.Severity as { Id?: number; Title?: string; Severity?: string; SeverityCode?: string; Level?: string } | undefined;
      const confirmedTicketObj = item.ConfirmedTicketId as { Id?: number; Title?: string; TicketCode?: string } | undefined;
      const ticketIdObj = item.TicketId as { Id?: number; Title?: string; TicketCode?: string } | undefined;
      const sourceVal = (item.SourceType as TicketSource) || "Portal";
      const rawCode = String(item.IntakeCode || "").trim();
      const createdId = Number(item.Id || idx + 1);
      const codeVal = rawCode || `INT-2026-${String(createdId).padStart(3, "0")}`;

      const rawSubject = String(item.Subject || item.Title || "Yêu cầu tiếp nhận").trim();
      const subjectVal = sanitizeText(rawSubject);

      const rawBody = String(item.BodyOriginal || item.Content || "").trim();
      const cleanBody = sanitizeText(rawBody) || "Chưa có nội dung ghi nhận.";

      const senderNameVal = sanitizeText(item.SenderName) || "Khách hàng Hotline/Chat";
      const senderEmailVal = String(item.SenderEmail || "").trim();
      const rejectVal = item.RejectionReason ? sanitizeText(item.RejectionReason) : undefined;
      const noteVal = item.Note ? sanitizeText(item.Note) : undefined;

      const severityVal = getSeverityVal(item);

      const parseIdVal = (val: unknown): number | string | undefined => {
        if (val === null || val === undefined || val === "") return undefined;
        const str = String(val).trim();
        const num = Number(str);
        return isNaN(num) ? str : num;
      };

      const sevLookupObj = (item.SeverityId || item.Severity) as Record<string, unknown> | undefined;
      const rawSevIdKey = String(item.SeverityId || (sevLookupObj?.Id !== undefined ? sevLookupObj.Id : "") || "").trim();
      const mappedLookup = severityLookupMap[rawSevIdKey];

      const severityCodeVal = String(sevLookupObj?.SeverityCode || mappedLookup?.code || "").trim();
      const levelVal = String(sevLookupObj?.Level || mappedLookup?.level || severityVal).trim();
      const refUrlObj = item.SourceReferenceUrl as { Url?: string } | undefined;
      const refUrlVal = refUrlObj?.Url || (typeof item.SourceReferenceUrl === "string" ? item.SourceReferenceUrl : undefined);

      const computedAlerts: string[] = [];
      if (sourceVal === "Hotline") computedAlerts.push("Ghi nhận cuộc gọi Hotline trực tiếp.");
      else if (sourceVal === "Chat") computedAlerts.push("Ghi nhận yêu cầu qua Live Chat.");
      else if (sourceVal === "Zalo") computedAlerts.push("Ghi nhận yêu cầu qua Zalo OA.");
      else if (sourceVal === "Teams") computedAlerts.push("Ghi nhận yêu cầu qua MS Teams.");
      else if (sourceVal === "Email") computedAlerts.push("Ghi nhận yêu cầu qua Email.");
      else if (sourceVal === "Portal") computedAlerts.push("Ghi nhận yêu cầu qua Portal Web.");
      else computedAlerts.push(`Ghi nhận yêu cầu từ kênh: ${sourceVal}`);

      if (severityVal === "Critical" || severityVal === "High") {
        computedAlerts.push("Cảnh báo mức độ ưu tiên cao từ kênh tiếp nhận.");
      }

      return {
        id: createdId,
        intakeCode: codeVal,
        requestNumber: codeVal,
        sourceType: sourceVal,
        source: sourceVal,
        sourceMessageId: item.SourceMessageId ? String(item.SourceMessageId) : undefined,
        contentHash: item.ContentHash ? String(item.ContentHash) : undefined,
        senderName: senderNameVal,
        senderEmail: senderEmailVal,
        subject: subjectVal,
        bodyOriginal: rawBody,
        content: cleanBody,
        receivedAt: String(item.ReceivedAt || item.Created || new Date().toISOString()),
        status: normalizeStatus(item.Status),
        suggestedCustomerId: parseIdVal(item.SuggestedCustomerIdId || item.SuggestedCustomerId),
        suggestedProjectId: parseIdVal(item.SuggestedProjectIdId || item.SuggestedProjectId),
        suggestedSerial: parseIdVal(item.SuggestedSerialId || item.SuggestedSerial) ? String(parseIdVal(item.SuggestedSerialId || item.SuggestedSerial)) : undefined,
        confirmedTicketId: confirmedTicketObj?.Id || ticketIdObj?.Id || parseIdVal(item.ConfirmedTicketIdId || item.ConfirmedTicketId || item.TicketIdId || item.TicketId),
        convertedTicketId: confirmedTicketObj?.TicketCode ? String(confirmedTicketObj.TicketCode) : (confirmedTicketObj?.Title ? String(confirmedTicketObj.Title) : (ticketIdObj?.TicketCode ? String(ticketIdObj.TicketCode) : (ticketIdObj?.Title ? String(ticketIdObj.Title) : (confirmedTicketObj?.Id ? `TK-2026-${String(confirmedTicketObj.Id).padStart(3, "0")}` : (item.ConfirmedTicketIdId ? `TK-2026-${String(item.ConfirmedTicketIdId).padStart(3, "0")}` : (ticketIdObj?.Id ? `TK-2026-${String(ticketIdObj.Id).padStart(3, "0")}` : (item.TicketIdId ? `TK-2026-${String(item.TicketIdId).padStart(3, "0")}` : undefined))))))),
        rejectionReason: rejectVal,
        rejectReason: rejectVal,
        severityId: parseIdVal(item.SeverityId) || severityObj?.Id,
        severityCode: severityCodeVal,
        level: levelVal,
        severity: severityVal,
        ticketType: item.TicketType ? String(item.TicketType) : undefined,
        note: noteVal,
        notes: noteVal,
        alerts: computedAlerts.length > 0 ? computedAlerts : undefined,
        sourceReferenceUrl: refUrlVal,
      };
    });

    if (this.isMockMode) {
      const existingIds = new Set(mapped.map((m) => m.id));
      const existingCodes = new Set(mapped.map((m) => m.intakeCode));

      const extraLocalItems = this.localState.filter(
        (local) => !existingIds.has(local.id) && !existingCodes.has(local.intakeCode),
      );

      const combined = [...extraLocalItems, ...mapped];
      return this.filterList(combined, filter);
    }

    // Mode SharePoint: Trả về 100% dữ liệu thực tế từ danh sách SharePoint List TSS_IntakeRequests
    return this.filterList(mapped, filter);
  }

  public async getIntakeById(id: number): Promise<IIntakeRequest | undefined> {
    if (this.isMockMode) {
      return this.localState.find((req) => req.id === id);
    }
    const all = await this.getIntakeRequests({ id });
    return all.find((req) => req.id === id);
  }



  public async acknowledgeIntake(id: number): Promise<void> {
    const target = this.localState.find((item) => item.id === id);
    if (target) {
      target.status = "InReview";
    }

    if (this.context && this.context.spHttpClient) {
      try {
        await this.updateItem(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, id, {
          Status: "InReview",
        });
      } catch {
        // Fallback local state
      }
    }
  }

  public async updateIntakeRequest(id: number, payload: import("../models/IIntakeRequest").IIntakeUpdatePayload): Promise<void> {
    const target = this.localState.find((item) => item.id === id);
    if (target) {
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
          const sevListRes = await this.getItems<Record<string, unknown>>("TSS_Severity", { top: 20 });
          if (sevListRes && sevListRes.items) {
            const targetSevStr = (payload.severity || "Medium").toLowerCase();
            const matched = sevListRes.items.find((item) => {
              const code = String(item.SeverityCode || "").toLowerCase();
              const lvl = String(item.Level || item.SeverityName || item.Title || "").toLowerCase();
              return lvl.includes(targetSevStr) || code.includes(targetSevStr);
            });
            if (matched && matched.Id) {
              severityId = Number(matched.Id);
            }
          }
        } catch (e) {
          console.warn("[IntakeRepository] Could not resolve severity ID for update", e);
        }

        const updatePayload: Record<string, unknown> = {
          Subject: payload.subject,
          BodyOriginal: payload.content,
          SourceType: payload.source,
          SenderName: payload.senderName,
          SenderEmail: payload.senderEmail || "",
          Note: payload.note || "",
        };

        if (severityId !== undefined) {
          updatePayload.SeverityIdId = severityId;
        }

        if (payload.sourceReferenceUrl) {
          updatePayload.SourceReferenceUrl = {
            Url: payload.sourceReferenceUrl,
            Description: "Reference URL"
          };
        } else {
          // Clear it if empty? SharePoint REST API might need a different payload to clear URL field, but passing null might work or skip.
          updatePayload.SourceReferenceUrl = null;
        }

        await this.updateItem(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, id, updatePayload);
      } catch (err) {
        console.error(`[IntakeRepository] Exception updating intake ${id} on SharePoint:`, err);
        throw new Error(`Lỗi cập nhật SharePoint: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }




  public async submitQuickIntake(payload: IQuickIntakePayload): Promise<IIntakeRequest> {
    const timestampSuffix = String(Date.now()).slice(-5);
    const intakeCode = `INT-${new Date().getFullYear()}-${timestampSuffix}`;
    const defaultSenderEmail = (ENV_TSS_OPERATIONS_MAILBOX || "").split(/[,;]/)[0].trim() || "hotline@ctin.vn";
    const senderEmail = (payload.senderEmail || defaultSenderEmail).trim();

    if (payload.sourceMessageId) {
      const isDuplicate = this.localState.some(
        (req) => req.sourceMessageId && req.sourceMessageId.toLowerCase() === payload.sourceMessageId!.toLowerCase()
      );
      if (isDuplicate) {
        throw new Error(`Đã tồn tại phiếu Tiếp nhận với SourceMessageId: ${payload.sourceMessageId}`);
      }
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

    this.localState = [newItem, ...this.localState];

    if (this.context && this.context.spHttpClient && this.context.pageContext) {
      try {
        let severityId: number | undefined = undefined;
        try {
          const sevListRes = await this.getItems<Record<string, unknown>>("TSS_Severity", { top: 20 });
          if (sevListRes && sevListRes.items) {
            const targetSevStr = (payload.severity || "Medium").toLowerCase();
            const matched = sevListRes.items.find((item) => {
              const code = String(item.SeverityCode || "").toLowerCase();
              const lvl = String(item.Level || item.SeverityName || item.Title || "").toLowerCase();
              return lvl.includes(targetSevStr) || code.includes(targetSevStr);
            });
            if (matched && matched.Id) {
              severityId = Number(matched.Id);
            }
          }
        } catch (e) {
          console.warn("[IntakeRepository] Could not resolve severity ID", e);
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

        if (severityId !== undefined) {
          payloadToSave.SeverityIdId = severityId;
        }

        if (payload.sourceMessageId?.trim()) payloadToSave.SourceMessageId = payload.sourceMessageId.trim();
        if (payload.suggestedSerial?.trim()) {
          const serialId = Number(payload.suggestedSerial.trim());
          if (!isNaN(serialId)) {
            payloadToSave.SuggestedSerialId = serialId;
          }
        }
        if (payload.sourceReferenceUrl?.trim()) {
          payloadToSave.SourceReferenceUrl = {
            Url: payload.sourceReferenceUrl.trim(),
            Description: "Reference URL"
          };
        }

        const result = await this.addItem<{ Id?: number; ID?: number }>(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, payloadToSave);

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
                    headers: {
                      "Accept": "application/json;odata=nometadata",
                      "Content-Type": "application/octet-stream"
                    }
                  });

                  if (!uploadRes.ok) {
                    console.warn(`[IntakeRepository] Failed to attach file ${att.fileName} to item ${createdId}.`);
                  }
                } catch (upErr) {
                  console.warn(`[IntakeRepository] Exception attaching file ${att.fileName}:`, upErr);
                }
              }
            });
            await Promise.all(uploadPromises);
          }
        }
      } catch (err) {
        console.error("[IntakeRepository] Exception writing quick intake to SharePoint:", err);
        // Quăng lỗi trực tiếp để hiển thị lên UI, không cần check absoluteUrl
        throw new Error(`Lỗi lưu danh sách SharePoint [${ENV_TSS_INTAKE_REQUESTS_LIST_TITLE}]: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    return newItem;
  }

  public async convertIntakeToTicket(payload: IIntakeConvertPayload): Promise<void> {
    const target = this.localState.find((item) => item.id === payload.intakeId);
    if (target) {
      target.status = "Confirmed";
      target.convertedTicketId = `TK-2026-${String(payload.intakeId).padStart(3, "0")}`;
    }

    if (this.context && this.context.spHttpClient) {
      try {
        const updatePayload: Record<string, unknown> = {
          Status: "Confirmed",
        };
        if (payload.confirmedTicketId) {
          updatePayload.ConfirmedTicketIdId = payload.confirmedTicketId;
        }
        if (payload.note) {
          updatePayload.Note = payload.note;
        }
        await this.updateItem(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, payload.intakeId, updatePayload);
      } catch (err) {
        console.error(`[IntakeRepository] Exception converting intake ${payload.intakeId} on SharePoint:`, err);
      }
    }
  }

  public async autoConvertIntake(payload: IIntakeConvertPayload): Promise<void> {
    const target = this.localState.find((item) => item.id === payload.intakeId);
    if (target) {
      target.status = "InReview";
      target.alerts = [...(target.alerts || []), "Thiếu Category hoặc Assignee khi Auto-Convert. Đã tự động chuyển về trạng thái InReview để xử lý thủ công."];
    }
    if (this.context && this.context.spHttpClient) {
      try {
        await this.updateItem(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, payload.intakeId, {
          Status: "InReview",
        });
      } catch (err) {
        console.error(`[IntakeRepository] Exception marking intake ${payload.intakeId} as InReview:`, err);
      }
    }
  }

  public async rejectIntakeRequest(payload: IIntakeRejectPayload): Promise<void> {
    const newStatus = payload.type === "Duplicate" ? "Duplicate" : "Rejected";
    const target = this.localState.find((item) => item.id === payload.intakeId);
    if (target) {
      target.status = newStatus;
      target.rejectionReason = payload.reason;
      target.rejectReason = payload.reason;
      if (payload.masterTicketNumber) {
        target.masterTicketNumber = payload.masterTicketNumber;
      }
    }

    if (this.context && this.context.spHttpClient) {
      try {
        await this.updateItem(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, payload.intakeId, {
          Status: newStatus,
          RejectionReason: payload.reason,
        });
      } catch (err) {
        console.error(`[IntakeRepository] Exception rejecting intake ${payload.intakeId} on SharePoint:`, err);
      }
    }
  }



  public async markIntakeAsTicketCreated(intakeId: number, ticketId: number): Promise<void> {
    const target = this.localState.find((item) => item.id === intakeId);
    if (target) {
      target.status = "Confirmed";
      target.convertedTicketId = `TK-2026-${String(ticketId).padStart(3, "0")}`;
      target.confirmedTicketId = ticketId;
    }

    if (this.context && this.context.spHttpClient) {
      try {
        await this.updateItem(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, intakeId, {
          Status: "Confirmed",
          ConfirmedTicketIdId: ticketId,
        });
      } catch (err) {
        console.error(`[IntakeRepository] Exception marking intake ${intakeId} as converted:`, err);
      }
    }
  }

  private filterLocalRequests(filter?: IIntakeFilter): readonly IIntakeRequest[] {
    return this.filterList(this.localState, filter);
  }

  private filterList(list: readonly IIntakeRequest[], filter?: IIntakeFilter): readonly IIntakeRequest[] {
    if (!filter) return list;
    return list.filter((item) => {
      if (filter.source && filter.source !== "All" && item.source !== filter.source && item.sourceType !== filter.source) {
        return false;
      }
      if (filter.severity && filter.severity !== "All" && item.severity !== filter.severity) {
        return false;
      }
      if (filter.status && filter.status !== "All") {
        const itemStatus = String(item.status || "").trim();
        if (filter.status === "InReview") {
          if (!/inreview|in_review|processing|acknowledged|đang xem xét|đang xử lý/i.test(itemStatus)) return false;
        } else if (filter.status === "Confirmed") {
          if (!/confirmed|confirm|converted|ticket|confirmticket/i.test(itemStatus)) return false;
        } else if (filter.status === "Rejected") {
          if (!/reject|từ chối/i.test(itemStatus)) return false;
        } else if (filter.status === "Duplicate") {
          if (!/duplicate|trùng lặp/i.test(itemStatus)) return false;
        } else if (filter.status === "New") {
          if (!/new|mới/i.test(itemStatus)) return false;
        } else if (itemStatus !== filter.status) {
          return false;
        }
      }
      if (filter.fromDate) {
        const itemTime = new Date(item.receivedAt).getTime();
        const fromTime = new Date(filter.fromDate).getTime();
        if (!isNaN(itemTime) && !isNaN(fromTime) && itemTime < fromTime) {
          return false;
        }
      }
      if (filter.toDate) {
        const itemTime = new Date(item.receivedAt).getTime();
        const toTime = new Date(`${filter.toDate}T23:59:59`).getTime();
        if (!isNaN(itemTime) && !isNaN(toTime) && itemTime > toTime) {
          return false;
        }
      }
      if (filter.keyword && filter.keyword.trim()) {
        const kw = filter.keyword.trim().toLowerCase();
        const matchesSubject = item.subject.toLowerCase().includes(kw);
        const matchesContent = (item.bodyOriginal || item.content || "").toLowerCase().includes(kw);
        const matchesSender = item.senderName.toLowerCase().includes(kw) || item.senderEmail.toLowerCase().includes(kw);
        const matchesCode = (item.intakeCode || item.requestNumber || "").toLowerCase().includes(kw);
        if (!matchesSubject && !matchesContent && !matchesSender && !matchesCode) {
          return false;
        }
      }
      return true;
    });
  }
}
