const MAX_TEXT_LENGTH = 32_000;
const MAX_SHORT_TEXT_LENGTH = 255;
const REQUEST_TYPES = new Set(["Incident", "FeatureRequest", "Consultation"]);
const TICKET_TYPES = new Set(["Incident", "Service Request"]);
const SEVERITY_LEVELS = new Set(["Low", "Medium", "High", "Critical"]);
const PRIORITIES = new Set(["P1", "P2", "P3", "P4"]);

export class TmsIntakeValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = "TmsIntakeValidationError";
    this.status = 400;
  }
}

const text = (value, field, { required = false, max = MAX_TEXT_LENGTH } = {}) => {
  const normalized = String(value ?? "").trim();
  if (required && !normalized) throw new TmsIntakeValidationError(`${field} là bắt buộc`);
  if (normalized.length > max) throw new TmsIntakeValidationError(`${field} vượt quá ${max} ký tự`);
  return normalized;
};

const positiveInteger = (value, field, { required = false } = {}) => {
  if (value === undefined || value === null || value === "") {
    if (required) throw new TmsIntakeValidationError(`${field} là bắt buộc`);
    return undefined;
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) throw new TmsIntakeValidationError(`${field} không hợp lệ`);
  return parsed;
};

export function validateTmsIntakePayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new TmsIntakeValidationError("Payload TMS phải là object");
  }
  for (const forbidden of ["Id", "ID", "id", "IntakeCode", "intakeCode"]) {
    if (Object.prototype.hasOwnProperty.call(payload, forbidden)) {
      throw new TmsIntakeValidationError(`${forbidden} do TSS/SharePoint quản lý, TMS không được gửi`);
    }
  }
  const schemaVersion = text(payload.schemaVersion, "schemaVersion", { required: true, max: 16 });
  if (schemaVersion !== "1.0") throw new TmsIntakeValidationError("schemaVersion không được hỗ trợ");

  const eventId = text(payload.eventId, "eventId", { required: true, max: MAX_SHORT_TEXT_LENGTH });
  const source = text(payload.source, "source", { required: true, max: 32 });
  if (source !== "Telegram") throw new TmsIntakeValidationError("source phải là Telegram");
  const occurredAt = text(payload.occurredAt, "occurredAt", { required: true, max: 64 });
  if (Number.isNaN(new Date(occurredAt).getTime())) throw new TmsIntakeValidationError("occurredAt không hợp lệ");

  const request = payload.request;
  if (!request || typeof request !== "object") throw new TmsIntakeValidationError("request là bắt buộc");
  const requestType = text(request.requestType, "request.requestType", { required: true, max: 32 });
  if (!REQUEST_TYPES.has(requestType)) throw new TmsIntakeValidationError("request.requestType không hợp lệ");
  const bodyOriginal = text(request.bodyOriginal, "request.bodyOriginal", { required: true });
  const subject = text(request.subject, "request.subject", { required: true, max: MAX_SHORT_TEXT_LENGTH });
  const contentHash = text(request.contentHash, "request.contentHash", { required: true, max: MAX_SHORT_TEXT_LENGTH });
  const externalRequestId = text(request.externalRequestId, "request.externalRequestId", { required: true, max: MAX_SHORT_TEXT_LENGTH });

  const requester = payload.requester;
  if (!requester || typeof requester !== "object") throw new TmsIntakeValidationError("requester là bắt buộc");
  const telegramChatId = text(requester.telegramChatId, "requester.telegramChatId", { required: true, max: 64 });
  const telegramUserId = text(requester.telegramUserId, "requester.telegramUserId", { required: true, max: 64 });
  const displayName = text(requester.displayName, "requester.displayName", { required: true, max: MAX_SHORT_TEXT_LENGTH });
  const username = text(requester.username, "requester.username", { max: MAX_SHORT_TEXT_LENGTH });
  const email = text(requester.email, "requester.email", { max: MAX_SHORT_TEXT_LENGTH });
  const phone = text(requester.phone, "requester.phone", { max: MAX_SHORT_TEXT_LENGTH });
  const organization = text(requester.organization, "requester.organization", { required: true, max: MAX_SHORT_TEXT_LENGTH });
  if (!email && !phone) throw new TmsIntakeValidationError("requester.email hoặc requester.phone là bắt buộc");

  const attachments = Array.isArray(payload.attachments) ? payload.attachments.slice(0, 20).map((item, index) => ({
    externalId: text(item?.externalId, `attachments[${index}].externalId`, { max: MAX_SHORT_TEXT_LENGTH }),
    fileName: text(item?.fileName, `attachments[${index}].fileName`, { required: true, max: MAX_SHORT_TEXT_LENGTH }),
    mediaType: text(item?.mediaType, `attachments[${index}].mediaType`, { max: 32 }),
    mimeType: text(item?.mimeType, `attachments[${index}].mimeType`, { max: 128 }),
    fileSize: Number.isSafeInteger(item?.fileSize) ? item.fileSize : undefined,
    downloadUrl: text(item?.downloadUrl, `attachments[${index}].downloadUrl`, { max: 2_048 }),
  })) : [];

  let analysis;
  if (payload.analysis !== undefined) {
    if (!payload.analysis || typeof payload.analysis !== "object" || Array.isArray(payload.analysis)) {
      throw new TmsIntakeValidationError("analysis phải là object");
    }
    const ticketType = text(payload.analysis.ticketType, "analysis.ticketType", { required: true, max: 32 });
    const severityLevel = text(payload.analysis.severityLevel, "analysis.severityLevel", { required: true, max: 32 });
    if (!TICKET_TYPES.has(ticketType)) throw new TmsIntakeValidationError("analysis.ticketType không hợp lệ");
    if (!SEVERITY_LEVELS.has(severityLevel)) throw new TmsIntakeValidationError("analysis.severityLevel không hợp lệ");
    const priorityProposal = text(payload.analysis.priorityProposal, "analysis.priorityProposal", { required: true, max: 8 });
    if (!PRIORITIES.has(priorityProposal)) throw new TmsIntakeValidationError("analysis.priorityProposal không hợp lệ");
    analysis = {
      title: text(payload.analysis.title, "analysis.title", { required: true, max: MAX_SHORT_TEXT_LENGTH }),
      summary: text(payload.analysis.summary, "analysis.summary", { required: true }),
      category: text(payload.analysis.category, "analysis.category", { max: 64 }),
      ticketType,
      severityLevel,
      priorityProposal,
      routeProposal: text(payload.analysis.routeProposal, "analysis.routeProposal", { required: true, max: 64 }),
      requesterName: text(payload.analysis.requesterName, "analysis.requesterName", { max: MAX_SHORT_TEXT_LENGTH }),
      requesterEmail: text(payload.analysis.requesterEmail, "analysis.requesterEmail", { max: MAX_SHORT_TEXT_LENGTH }),
      requesterPhone: text(payload.analysis.requesterPhone, "analysis.requesterPhone", { max: 64 }),
      organization: text(payload.analysis.organization, "analysis.organization", { max: MAX_SHORT_TEXT_LENGTH }),
      customerName: text(payload.analysis.customerName, "analysis.customerName", { max: MAX_SHORT_TEXT_LENGTH }),
      projectName: text(payload.analysis.projectName, "analysis.projectName", { max: MAX_SHORT_TEXT_LENGTH }),
      deviceName: text(payload.analysis.deviceName, "analysis.deviceName", { max: MAX_SHORT_TEXT_LENGTH }),
      suggestedSerial: text(payload.analysis.suggestedSerial, "analysis.suggestedSerial", { max: MAX_SHORT_TEXT_LENGTH }),
      customerId: positiveInteger(payload.analysis.customerId, "analysis.customerId", { required: true }),
      projectId: positiveInteger(payload.analysis.projectId, "analysis.projectId", { required: true }),
      deviceId: positiveInteger(payload.analysis.deviceId, "analysis.deviceId"),
      severityId: positiveInteger(payload.analysis.severityId, "analysis.severityId"),
      missingInformation: Array.isArray(payload.analysis.missingInformation)
        ? payload.analysis.missingInformation.map((item, index) => text(item, `analysis.missingInformation[${index}]`, { max: MAX_SHORT_TEXT_LENGTH })).filter(Boolean).slice(0, 20)
        : [],
      confidence: text(payload.analysis.confidence, "analysis.confidence", { max: 16 }),
      ruleId: text(payload.analysis.ruleId, "analysis.ruleId", { max: 64 }),
      llm: payload.analysis.llm && typeof payload.analysis.llm === "object" ? payload.analysis.llm : {},
      security: payload.analysis.security && typeof payload.analysis.security === "object" ? payload.analysis.security : {},
    };
  } else {
    throw new TmsIntakeValidationError("analysis là bắt buộc");
  }

  return {
    schemaVersion,
    eventId,
    occurredAt: new Date(occurredAt).toISOString(),
    source,
    request: {
      externalRequestId,
      requestType,
      subject,
      bodyOriginal,
      contentHash,
      confirmedAt: text(request.confirmedAt, "request.confirmedAt", { max: 64 }),
    },
    requester: { telegramChatId, telegramUserId, displayName, username, email, phone, organization },
    attachments,
    ...(analysis ? { analysis } : {}),
  };
}

export function mapTmsPayloadToSharePoint(payload, { sourceType = "Chat" } = {}) {
  const metadata = {
    source: "TMS Bot",
    schemaVersion: payload.schemaVersion,
    eventId: payload.eventId,
    externalRequestId: payload.request.externalRequestId,
    requestType: payload.request.requestType,
    telegramChatId: payload.requester.telegramChatId,
    telegramUserId: payload.requester.telegramUserId,
    telegramUsername: payload.requester.username || undefined,
    phone: payload.requester.phone || undefined,
    organization: payload.requester.organization || undefined,
    attachments: payload.attachments.length ? payload.attachments : undefined,
    analysis: payload.analysis || undefined,
  };
  return {
    sourceMessageId: payload.eventId,
    contentHash: payload.request.contentHash,
    fields: {
      // The current TSS_IntakeRequests choice column has Chat, not Telegram.
      // Keep the origin in Note and make the SharePoint choice configurable so
      // it can be switched to Telegram after that choice is added to the list.
      SourceType: sourceType,
      SourceMessageId: payload.eventId,
      ContentHash: payload.request.contentHash,
      SenderName: payload.requester.displayName,
      SenderEmail: payload.requester.email,
      SenderPhone: payload.requester.phone,
      Subject: payload.request.subject,
      BodyOriginal: payload.request.bodyOriginal,
      ...(payload.analysis?.ticketType ? { TicketType: payload.analysis.ticketType } : {}),
      ...(payload.analysis?.customerId ? { SuggestedCustomerIdId: payload.analysis.customerId } : {}),
      ...(payload.analysis?.projectId ? { SuggestedProjectIdId: payload.analysis.projectId } : {}),
      ...(payload.analysis?.deviceId ? { SuggestedDeviceIdId: payload.analysis.deviceId } : {}),
      ...(payload.analysis?.severityId ? { SeverityIdId: payload.analysis.severityId } : {}),
      ReceivedAt: payload.occurredAt,
      Status: "New",
      Note: JSON.stringify(metadata),
    },
  };
}
