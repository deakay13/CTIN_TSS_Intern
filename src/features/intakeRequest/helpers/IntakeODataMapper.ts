import { formatSupportText } from "@features/supportCore";
import type { TicketSeverity, TicketSource } from "@features/supportCore";
import type { IIntakeRequest, IntakeRequestStatus, IIntakeAttachment } from "../models/IIntakeRequest";
import { formatCurrentIntakeEmailBody } from "./intakeEmailBodyPresentation";
import { readIntakeEmailCc, readIntakeEmailRecipients } from "./intakeEmailCcMapper";

const formatLookupLabel = (code: unknown, name: unknown, fallback: unknown): string | undefined => {
  const codeText = String(code || "").trim();
  const nameText = String(name || "").trim();
  const fallbackText = String(fallback || "").trim();

  if (codeText && nameText && codeText.toLowerCase() === nameText.toLowerCase()) return codeText;
  if (codeText && nameText) return `${codeText} - ${nameText}`;
  return codeText || nameText || fallbackText || undefined;
};

export class IntakeODataMapper {
  public static sanitizeText(raw?: unknown): string {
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
  }

  public static normalizeStatus(raw?: unknown): IntakeRequestStatus {
    if (!raw) return "Confirmed";
    const str = String(raw).trim();
    if (/reject|rejected|từ chối/i.test(str)) return "Rejected";
    if (/duplicate|duplicated|trùng lặp/i.test(str)) return "Duplicate";
    if (/completed|hoàn tất/i.test(str)) return "Completed";
    if (/archived|lưu trữ/i.test(str)) return "Archived";
    // INT-EMAIL-02 statuses – matched before the legacy Confirmed fallback
    if (/^needsreview$|^needs_review$|^chờ xem xét$/i.test(str)) return "NeedsReview";
    if (/^routed$/i.test(str)) return "Routed";
    // Intake is confirmed automatically when it is received. Keep legacy
    // New/InReview and other non-terminal values readable as the new
    // actionable Confirmed state.
    return "Confirmed";
  }


  public static getSeverityVal(rawItem: Record<string, unknown>): TicketSeverity {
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

    // 1. Text labels
    if (/critical|khẩn cấp/i.test(allText)) return "Critical";
    if (/high|cao/i.test(allText)) return "High";
    if (/medium|trung bình/i.test(allText)) return "Medium";
    if (/low|thấp/i.test(allText)) return "Low";

    // 2. Exact codes
    if (/SVRT-04|SVRT4/i.test(allText)) return "Critical";
    if (/SVRT-03|SVRT3/i.test(allText)) return "High";
    if (/SVRT-02|SVRT2/i.test(allText)) return "Medium";
    if (/SVRT-01|SVRT1/i.test(allText)) return "Low";

    // 3. Exact IDs
    for (const str of candidateStrings) {
      if (str === "4" || str.endsWith("-04") || str.endsWith("-4")) return "Critical";
      if (str === "3" || str.endsWith("-03") || str.endsWith("-3")) return "High";
      if (str === "1" || str.endsWith("-02") || str.endsWith("-2")) return "Medium";
      if (str === "2" || str.endsWith("-01") || str.endsWith("-1")) return "Low";
    }

    return "Medium";
  }

  public static mapODataToIntakeRequests(
    items: Record<string, unknown>[],
    severityLookupMap: Record<string, { code?: string; level?: string }>
  ): IIntakeRequest[] {
    return items.map((item, idx) => {
      const severityObj = item.Severity as { Id?: number; Title?: string; Severity?: string; SeverityCode?: string; Level?: string } | undefined;
      const confirmedTicketObj = item.ConfirmedTicketId as { Id?: number; Title?: string; TicketCode?: string } | undefined;
      const ticketIdObj = item.TicketId as { Id?: number; Title?: string; TicketCode?: string } | undefined;
      const sourceVal = String(item.SourceType || "Portal").trim();
      const rawCode = String(item.IntakeCode || "").trim();
      const createdId = Number(item.Id || idx + 1);
      const codeVal = rawCode || `INT-2026-${String(createdId).padStart(3, "0")}`;

      const rawSubject = String(item.Subject || item.Title || "Yêu cầu tiếp nhận").trim();
      const subjectVal = this.sanitizeText(rawSubject);

      const rawBody = String(item.BodyOriginal || item.Content || "").trim();
      const cleanBody = (sourceVal.toLowerCase() === "email"
        ? formatCurrentIntakeEmailBody(rawBody, subjectVal)
        : formatSupportText(rawBody)) || "Chưa có nội dung ghi nhận.";

      const rawSenderName = this.sanitizeText(item.SenderName);
      const senderEmailVal = String(item.SenderEmail || "").trim();
      const senderPhoneVal = String(item.SenderPhone || item.CustomerPhone || item.Phone || "").trim();

      let resolvedSenderName = rawSenderName;

      // Giữ đúng danh tính người gửi; thông tin khách hàng gợi ý chỉ dùng cho liên kết riêng.
      if (!resolvedSenderName || resolvedSenderName.includes("@") || resolvedSenderName.toLowerCase() === senderEmailVal.toLowerCase()) {
        const targetEmail = senderEmailVal || (rawSenderName.includes("@") ? rawSenderName : "");
        if (targetEmail.includes("@")) {
          resolvedSenderName = targetEmail.split("@")[0].trim();
        } else if (!resolvedSenderName) {
          resolvedSenderName = "Khách hàng Hotline/Chat";
        }
      }

      const rejectVal = item.RejectionReason ? this.sanitizeText(item.RejectionReason) : undefined;
      const explanationVal = item.RejectExplanation ? this.sanitizeText(item.RejectExplanation) : undefined;
      const noteVal = item.Note ? this.sanitizeText(item.Note) : undefined;
      let botAnalysis: Record<string, any> | undefined;
      try {
        const noteJson = item.Note ? JSON.parse(String(item.Note)) : undefined;
        if (noteJson?.analysis && typeof noteJson.analysis === "object") botAnalysis = noteJson.analysis;
      } catch { /* Note may contain normal support text. */ }

      const parseIdVal = (val: unknown): number | string | undefined => {
        if (val === null || val === undefined || val === "") return undefined;
        const str = String(val).trim();
        const num = Number(str);
        return isNaN(num) ? str : num;
      };

      const sevLookupObj = (item.SeverityId || item.Severity) as Record<string, unknown> | undefined;
      const duplicateOfIntakeObj = item.DuplicateOfIntake as Record<string, unknown> | undefined;
      const rawSevIdKey = String(item.SeverityIdId || item.SeverityId || (sevLookupObj?.Id !== undefined ? sevLookupObj.Id : "") || "").trim();
      const mappedLookup = severityLookupMap[rawSevIdKey];

      const severityCodeVal = String(sevLookupObj?.SeverityCode || mappedLookup?.code || "").trim();
      const levelVal = String(sevLookupObj?.Level || mappedLookup?.level || botAnalysis?.severityLevel || "").trim() || "Medium";
      const refUrlObj = item.SourceReferenceUrl as { Url?: string } | undefined;
      const refUrlVal = refUrlObj?.Url || (typeof item.SourceReferenceUrl === "string" ? item.SourceReferenceUrl : undefined);

      const alerts: string[] = [];
      if (levelVal === "Critical" || levelVal === "High") {
        alerts.push("Cảnh báo ưu tiên xử lý khẩn cấp.");
      }
      const computedAlerts: string[] = [...alerts];

      const serialLookup = item.SuggestedSerial as Record<string, unknown> | undefined;
      const serialLookupId = serialLookup?.Id ?? item.SuggestedSerialId;
      const serialLookupIdText = serialLookupId === null || serialLookupId === undefined
        ? ""
        : String(serialLookupId).trim();
      const serialTitle = typeof item.SuggestedSerial === "object" && item.SuggestedSerial
        ? String(serialLookup?.Title || "").trim()
        : "";
      const serialFromLookup = typeof item.SuggestedSerial === "object" && item.SuggestedSerial
        ? String(serialLookup?.SerialNumberNormalized || "").trim() || (serialTitle && serialTitle !== serialLookupIdText ? serialTitle : "")
        : "";
      const serialFromRawValue = typeof item.SuggestedSerial === "string" ? item.SuggestedSerial.trim() : "";
      const suggestedSerial = serialFromLookup
        || (serialFromRawValue && serialFromRawValue !== serialLookupIdText ? serialFromRawValue : "")
        || (botAnalysis?.suggestedSerial ? String(botAnalysis.suggestedSerial).trim() : undefined);

      const customerLookup = typeof item.SuggestedCustomerId === "object" && item.SuggestedCustomerId
        ? item.SuggestedCustomerId as Record<string, unknown>
        : undefined;
      const projectLookup = typeof item.SuggestedProjectId === "object" && item.SuggestedProjectId
        ? item.SuggestedProjectId as Record<string, unknown>
        : undefined;
      const deviceLookup = typeof item.SuggestedDeviceId === "object" && item.SuggestedDeviceId
        ? item.SuggestedDeviceId as Record<string, unknown>
        : undefined;
      const suggestedCustomer = customerLookup
        ? formatLookupLabel(customerLookup.CustomerCode, customerLookup.CustomerName, customerLookup.Title)
        : (botAnalysis?.customerName || botAnalysis?.organization || parseIdVal(item.SuggestedCustomerIdId || item.SuggestedCustomerId) || undefined);
      const suggestedProject = projectLookup
        ? formatLookupLabel(projectLookup.ProjectCode, projectLookup.ProjectName || projectLookup.Title, projectLookup.Title)
        : (botAnalysis?.projectName || parseIdVal(item.SuggestedProjectIdId || item.SuggestedProjectId) || undefined);
      const suggestedDevice = deviceLookup
        ? formatLookupLabel(deviceLookup.DeviceCode, deviceLookup.DeviceName || deviceLookup.Title, deviceLookup.Title)
        : (botAnalysis?.deviceName || parseIdVal(item.SuggestedDeviceIdId || item.SuggestedDeviceId) || undefined);

      return {
        id: createdId,
        intakeCode: codeVal,
        requestNumber: codeVal,
        sourceType: sourceVal as import("@features/supportCore").TicketSource,
        source: sourceVal as import("@features/supportCore").TicketSource,
        sourceMessageId: item.SourceMessageId ? String(item.SourceMessageId) : undefined,
        contentHash: item.ContentHash ? String(item.ContentHash) : `gen-${Math.abs(Array.from(subjectVal + rawBody).reduce((hash, char) => (hash << 5) - hash + char.charCodeAt(0), 0) | 0).toString(16)}`,
        senderName: resolvedSenderName,
        senderEmail: senderEmailVal,
        emailToRecipients: readIntakeEmailRecipients(item.ToRecipientsJson),
        emailCcRecipients: readIntakeEmailCc(item.CcRecipientsJson),
        senderPhone: senderPhoneVal || undefined,
        subject: subjectVal,
        bodyOriginal: rawBody,
        content: cleanBody,
        receivedAt: String(item.ReceivedAt || item.Created || new Date().toISOString()),
        status: this.normalizeStatus(item.Status),
        suggestedCustomerId: suggestedCustomer,
        suggestedCustomerRawId: parseIdVal(item.SuggestedCustomerIdId) as number | undefined,
        suggestedCustomerCode: typeof item.SuggestedCustomerId === "object" && item.SuggestedCustomerId
          ? String((item.SuggestedCustomerId as Record<string, unknown>).CustomerCode || "").trim() || undefined
          : undefined,
        suggestedProjectId: suggestedProject,
        suggestedProjectRawId: parseIdVal(item.SuggestedProjectIdId) as number | undefined,
        suggestedProjectCode: typeof item.SuggestedProjectId === "object" && item.SuggestedProjectId
          ? String((item.SuggestedProjectId as Record<string, unknown>).ProjectCode || "").trim() || undefined
          : undefined,
        suggestedDeviceId: suggestedDevice,
        suggestedDeviceRawId: parseIdVal(item.SuggestedDeviceIdId) as number | undefined,
        suggestedSerial: suggestedSerial || undefined,
        suggestedSerialRawId: parseIdVal(item.SuggestedSerialId) as number | undefined,
        confirmedTicketId: confirmedTicketObj?.Id || ticketIdObj?.Id || parseIdVal(item.ConfirmedTicketIdId || item.ConfirmedTicketId || item.TicketIdId || item.TicketId),
        convertedTicketId: confirmedTicketObj?.TicketCode ? String(confirmedTicketObj.TicketCode) : (confirmedTicketObj?.Title ? String(confirmedTicketObj.Title) : (ticketIdObj?.TicketCode ? String(ticketIdObj.TicketCode) : (ticketIdObj?.Title ? String(ticketIdObj.Title) : (confirmedTicketObj?.Id ? `TK-2026-${String(confirmedTicketObj.Id).padStart(3, "0")}` : (item.ConfirmedTicketIdId ? `TK-2026-${String(item.ConfirmedTicketIdId).padStart(3, "0")}` : (ticketIdObj?.Id ? `TK-2026-${String(ticketIdObj.Id).padStart(3, "0")}` : (item.TicketIdId ? `TK-2026-${String(item.TicketIdId).padStart(3, "0")}` : undefined))))))),
        duplicateOfIntakeId: parseIdVal(item.DuplicateOfIntakeId || duplicateOfIntakeObj?.Id) as number | undefined,
        duplicateOfIntakeCode: duplicateOfIntakeObj?.IntakeCode ? String(duplicateOfIntakeObj.IntakeCode) : undefined,
        rejectionReason: rejectVal,
        rejectExplanation: explanationVal,
        severityId: parseIdVal(item.SeverityIdId || item.SeverityId)
          || (sevLookupObj?.Id ? parseIdVal(sevLookupObj.Id) : undefined)
          || parseIdVal(botAnalysis?.severityId),
        severityCode: severityCodeVal,
        level: levelVal,
        ticketType: item.TicketType ? String(item.TicketType) : (botAnalysis?.ticketType || undefined),
        priorityProposal: botAnalysis?.priorityProposal ? String(botAnalysis.priorityProposal) : undefined,
        note: noteVal,
        isReplied: item.IsReply === true || item.IsReply === "true" || item.IsReply === 1 || String(item.IsReply).toLowerCase() === "yes",
        alerts: computedAlerts.length > 0 ? computedAlerts : [],
        sourceReferenceUrl: refUrlVal,
        attachments: [] as IIntakeAttachment[],
        // INT-EMAIL-02: email classification projection (optional; absent on non-email rows)
        intakeIdempotencyKey: item.IntakeIdempotencyKey ? String(item.IntakeIdempotencyKey) : undefined,
        emailClassification: item.Classification ? String(item.Classification) : undefined,
        classificationReason: item.ClassificationReason ? String(item.ClassificationReason) : undefined,
        classificationStatus: item.ClassificationStatus ? String(item.ClassificationStatus) : undefined,
        mailboxFolder: item.MailboxFolder ? String(item.MailboxFolder) : undefined,
        moveStatus: item.MoveStatus ? String(item.MoveStatus) : undefined,
        matchedTicketId: item.MatchedTicketIdId ? Number(item.MatchedTicketIdId) : undefined,
        matchedThreadKey: item.MatchedThreadKey ? String(item.MatchedThreadKey) : undefined,
      };
    });
  }
}
