import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_INTAKE_REQUESTS_LIST_TITLE,
  ENV_TSS_INTAKE_ATTACHMENTS_LIST_TITLE,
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
  IIntakeIntegrationLog,
  IIntakeRejectPayload,
  IIntakeRequest,
  IntakeRequestStatus,
  INotificationLog,
  IQuickIntakePayload,
} from "../models/IIntakeRequest";

export interface IIntakeRepository {
  getIntakeRequests(filter?: IIntakeFilter): Promise<readonly IIntakeRequest[]>;
  getIntakeById(id: number): Promise<IIntakeRequest | undefined>;
  getAttachmentsForIntake(intakeId: number): Promise<readonly IIntakeAttachment[]>;
  getNotificationLogs(intakeId?: number): Promise<readonly INotificationLog[]>;
  acknowledgeIntake(id: number): Promise<void>;
  getIntegrationLogs(): Promise<readonly IIntakeIntegrationLog[]>;
  submitQuickIntake(payload: IQuickIntakePayload): Promise<IIntakeRequest>;
  convertIntakeToTicket(payload: IIntakeConvertPayload): Promise<void>;
  rejectIntakeRequest(payload: IIntakeRejectPayload): Promise<void>;
  retryIntegrationSync(channelId: number): Promise<void>;
}

export const MOCK_INTAKE_REQUESTS: readonly IIntakeRequest[] = [];

export const MOCK_INTEGRATION_LOGS: readonly IIntakeIntegrationLog[] = [];

import { ENV_TSS_DATA_SOURCE } from "@config/EnvConfig";

export default class IntakeRepository extends ListRepository implements IIntakeRepository {
  private isMockMode: boolean = String(ENV_TSS_DATA_SOURCE).toLowerCase() === "mock";
  private localState: IIntakeRequest[] = String(ENV_TSS_DATA_SOURCE).toLowerCase() === "mock" ? [...MOCK_INTAKE_REQUESTS] : [];
  private localLogs: IIntakeIntegrationLog[] = [...MOCK_INTEGRATION_LOGS];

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
      // Truy vấn danh sách trực tiếp từ SharePoint (tránh lỗi 400 OData do danh sách cột Lookup)
      const queryResult = await this.getItems<Record<string, unknown>>(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, {
        top: 100,
      });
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
      if (/confirm|converted|ticket/i.test(str)) return "Converted";
      if (/inreview|in_review|processing|acknowledged|đang xử lý/i.test(str)) return "Processing";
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
      const severityObj = item.Severity as { Id?: number; Title?: string; Severity?: string } | undefined;
      const confirmedTicketObj = item.ConfirmedTicketId as { Id?: number; Title?: string } | undefined;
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
        suggestedCustomerId: parseIdVal(item.SuggestedCustomerId),
        suggestedProjectId: parseIdVal(item.SuggestedProjectId),
        suggestedSerial: item.SuggestedSerial ? String(item.SuggestedSerial) : undefined,
        confirmedTicketId: confirmedTicketObj?.Id || parseIdVal(item.ConfirmedTicketId),
        convertedTicketId: confirmedTicketObj?.Id ? `TK-2026-${confirmedTicketObj.Id}` : (item.ConfirmedTicketId ? String(item.ConfirmedTicketId) : undefined),
        rejectionReason: rejectVal,
        rejectReason: rejectVal,
        severityId: parseIdVal(item.SeverityId) || severityObj?.Id,
        severityCode: severityCodeVal,
        level: levelVal,
        severity: severityVal,
        ticketType: item.TicketType ? String(item.TicketType) : undefined,
        note: noteVal,
        notes: noteVal,
        alerts: sourceVal === "Hotline" ? ["Ghi nhận cuộc gọi Hotline trực tiếp."] : (severityVal === "Critical" || severityVal === "High" ? ["Cảnh báo mức độ ưu tiên cao từ kênh tiếp nhận."] : undefined),
        sourceReferenceUrl: item.SourceReferenceUrl ? (typeof item.SourceReferenceUrl === "object" ? (item.SourceReferenceUrl as any).Url : String(item.SourceReferenceUrl)) : undefined,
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
    const all = await this.getIntakeRequests();
    const item = all.find((req) => req.id === id);
    if (!item) return undefined;

    // Load tệp đính kèm tương ứng từ danh sách TSS_IntakeAttachments
    const attachments = await this.getAttachmentsForIntake(id);
    return {
      ...item,
      attachments: attachments.length > 0 ? attachments : item.attachments,
    };
  }

  public async getAttachmentsForIntake(intakeId: number): Promise<readonly IIntakeAttachment[]> {
    if (!this.context || !this.context.spHttpClient) {
      const found = this.localState.find((item) => item.id === intakeId);
      return found?.attachments || [];
    }

    try {
      // Đọc bảng TSS_IntakeAttachments với các trường: IntakeId (Lookup) và FileUrl (URL)
      const queryResult = await this.getItems<Record<string, unknown>>(ENV_TSS_INTAKE_ATTACHMENTS_LIST_TITLE, {
        select: ["Id", "IntakeId/Id", "FileUrl"],
        expand: ["IntakeId"],
        filter: `IntakeId/Id eq ${intakeId}`,
      });

      const items = queryResult.items || [];
      if (items.length === 0) {
        const found = this.localState.find((item) => item.id === intakeId);
        return found?.attachments || [];
      }

      return items.map((item) => {
        const rawUrl = typeof item.FileUrl === "object" ? (item.FileUrl as any)?.Url : String(item.FileUrl || "");
        const desc = typeof item.FileUrl === "object" ? (item.FileUrl as any)?.Description : "";
        const fileName = desc || rawUrl.split("/").pop() || "Attachment";
        return {
          id: Number(item.Id),
          intakeId: Number((item.IntakeId as any)?.Id || item.IntakeId || intakeId),
          fileName,
          fileUrl: rawUrl,
        };
      });
    } catch {
      const found = this.localState.find((item) => item.id === intakeId);
      return found?.attachments || [];
    }
  }

  public async getNotificationLogs(intakeId?: number): Promise<readonly INotificationLog[]> {
    if (!this.context || !this.context.spHttpClient) {
      return [];
    }

    try {
      // Đọc bảng TSS_NotificationLogs với các trường: Channel (Choice), Status (Choice), TicketID (Lookup), IntakeID (Lookup)
      const queryResult = await this.getItems<Record<string, unknown>>(ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE, {
        select: ["Id", "Channel", "Status", "TicketID/Id", "IntakeID/Id", "Created"],
        expand: ["TicketID", "IntakeID"],
        filter: intakeId ? `IntakeID/Id eq ${intakeId}` : undefined,
        orderBy: [{ field: "Created", ascending: false }],
        top: 100,
      });

      const items = queryResult.items || [];
      return items.map((item) => ({
        id: Number(item.Id),
        channel: String(item.Channel || "Email"),
        status: String(item.Status || "Success"),
        ticketId: (item.TicketID as any)?.Id ? Number((item.TicketID as any).Id) : undefined,
        intakeId: (item.IntakeID as any)?.Id ? Number((item.IntakeID as any).Id) : undefined,
        created: String(item.Created || new Date().toISOString()),
      }));
    } catch {
      return [];
    }
  }

  public async acknowledgeIntake(id: number): Promise<void> {
    const target = this.localState.find((item) => item.id === id);
    if (target) {
      target.status = "Acknowledged";
    }

    if (this.context && this.context.spHttpClient) {
      try {
        await this.updateItem(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, id, {
          Status: "Acknowledged",
        });
      } catch {
        // Fallback local state
      }
    }
  }

  public async getIntegrationLogs(): Promise<readonly IIntakeIntegrationLog[]> {
    return this.localLogs;
  }

  public async submitQuickIntake(payload: IQuickIntakePayload): Promise<IIntakeRequest> {
    const timestampSuffix = String(Date.now()).slice(-5);
    const intakeCode = `INT-${new Date().getFullYear()}-${timestampSuffix}`;
    const defaultSenderEmail = (ENV_TSS_OPERATIONS_MAILBOX || "").split(/[,;]/)[0].trim() || "hotline@ctin.vn";
    const senderEmail = (payload.senderEmail || defaultSenderEmail).trim();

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
      attachments: payload.attachments ? payload.attachments.map((att, idx) => ({ id: idx + 1, fileName: att.fileName, fileUrl: att.fileUrl })) : [],
      alerts: payload.source === "Hotline" ? ["Ghi nhận cuộc gọi Hotline trực tiếp."] : [],
    };

    this.localState = [newItem, ...this.localState];

    if (this.context && this.context.spHttpClient && this.context.pageContext) {
      try {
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

        if (payload.sourceMessageId?.trim()) payloadToSave.SourceMessageId = payload.sourceMessageId.trim();
        if (payload.suggestedSerial?.trim()) payloadToSave.SuggestedSerial = payload.suggestedSerial.trim();
        if (payload.sourceReferenceUrl?.trim()) payloadToSave.SourceReferenceUrl = payload.sourceReferenceUrl.trim();

        const result = await this.addItem<{ Id?: number; ID?: number }>(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, payloadToSave);

        const createdId = Number(result?.Id || result?.ID);
        if (createdId && !isNaN(createdId)) {
          const generatedCode = `INT-2026-${String(createdId).padStart(4, "0")}`;
          newItem.id = createdId;
          newItem.intakeCode = generatedCode;
          newItem.requestNumber = generatedCode;

          if (payload.attachments && payload.attachments.length > 0) {
            for (const att of payload.attachments) {
              try {
                await this.addItem(ENV_TSS_INTAKE_ATTACHMENTS_LIST_TITLE, {
                  IntakeIdId: createdId,
                  FileUrl: {
                    Url: att.fileUrl,
                    Description: att.fileName,
                  },
                });
              } catch (attErr) {
                console.warn("[IntakeRepository] Exception saving row to TSS_IntakeAttachments:", attErr);
              }
            }
          }
        }
      } catch (err) {
        console.error("[IntakeRepository] Exception writing quick intake to SharePoint:", err);
        // Quăng lỗi trực tiếp nếu đang ở môi trường SharePoint thực tế để hiển thị lên UI
        if (this.context.pageContext?.web?.absoluteUrl) {
          throw new Error(`Lỗi lưu danh sách SharePoint [${ENV_TSS_INTAKE_REQUESTS_LIST_TITLE}]: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    }

    return newItem;
  }

  public async convertIntakeToTicket(payload: IIntakeConvertPayload): Promise<void> {
    const target = this.localState.find((item) => item.id === payload.intakeId);
    if (target) {
      target.status = "Converted";
      target.convertedTicketId = `TK-2026-${String(payload.intakeId).padStart(3, "0")}`;
    }

    if (this.context && this.context.spHttpClient) {
      try {
        const updatePayload: Record<string, unknown> = {
          Status: "Converted",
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

  public async retryIntegrationSync(channelId: number): Promise<void> {
    const target = this.localLogs.find((l) => l.id === channelId);
    if (target) {
      target.status = "Success";
      target.lastSyncTime = new Date().toISOString();
      target.errorMessage = undefined;
      target.recordsProcessed += 5;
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
        if (filter.status === "Processing" || filter.status === "Acknowledged") {
          if (!/processing|acknowledged|inreview|in_review|đang xử lý/i.test(itemStatus)) return false;
        } else if (filter.status === "Converted") {
          if (!/converted|confirm|ticket/i.test(itemStatus)) return false;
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
