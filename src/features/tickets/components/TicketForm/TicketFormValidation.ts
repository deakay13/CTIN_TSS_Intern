import type { ITicketFormValues } from "./TicketForm";

export type TicketFormField = keyof ITicketFormValues;
export type TicketFormErrors = Partial<Record<TicketFormField, string>>;

const REQUESTER_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Pure intake validation; catalog and serial resolver errors are supplied by injected integrations. */
export const validateTicketForm = (values: ITicketFormValues): TicketFormErrors => {
  const errors: TicketFormErrors = {};
  if (!values.summary.trim()) errors.summary = "Vui lòng nhập tiêu đề yêu cầu.";
  if (!values.description?.trim()) errors.description = "Vui lòng nhập mô tả yêu cầu.";
  if (!values.requesterEmail.trim() && !values.requesterName?.trim()) {
    errors.requesterEmail = "Vui lòng nhập email hoặc tên người yêu cầu.";
  } else if (values.requesterEmail.trim() && !REQUESTER_EMAIL_PATTERN.test(values.requesterEmail.trim())) {
    errors.requesterEmail = "Email người yêu cầu không đúng định dạng.";
  }
  if (values.source === "Email" && !values.requesterEmail.trim()) {
    errors.requesterEmail = "Kênh Email yêu cầu phải có email người yêu cầu.";
  }
  if (!values.source) errors.source = "Vui lòng chọn kênh tiếp nhận.";

  const serial = values.serial.trim();
  if (!serial) errors.serial = "Vui lòng nhập số sê-ri thiết bị.";
  else if (["N/A", "NA", "UNKNOWN", "TEST"].includes(serial.toUpperCase())) errors.serial = "Số sê-ri không hợp lệ. Không được dùng N/A, NA, Unknown hoặc Test.";
  const state = values.scopeResolutionState || (values.scopeStatus === "InScope" ? "Matched" : values.scopeStatus);
  // Customer/Project/Device are optional by the create contract. Canonical
  // lookup consistency is checked again by the command service.
  if (state === "OutOfScope") {
    if (values.deviceId !== undefined) errors.deviceId = "Số sê-ri ngoài phạm vi không được gắn Thiết bị.";
    if (!values.customerProvidedConfirmed) errors.customerProvidedConfirmed = "Vui lòng xác nhận số sê-ri do khách hàng cung cấp.";
    if (!values.serialSource?.trim()) errors.serialSource = "Vui lòng nhập nguồn số sê-ri.";
    if (!values.scopeVerificationNote?.trim()) errors.scopeVerificationNote = "Vui lòng nhập ghi chú xác minh số sê-ri.";
  } else if (state === "NeedsReview" && values.supportProjectId === undefined && values.projectId === undefined) {
    errors.supportProjectId = "Vui lòng chọn Dự án liên kết với thiết bị.";
  } else if (state === "Corrected") {
    if (values.supportProjectId === undefined && values.projectId === undefined) errors.supportProjectId = "Vui lòng chọn Dự án để hiệu chỉnh phạm vi.";
    if (values.customerId === undefined) errors.customerId = "Vui lòng chọn Khách hàng phù hợp với Dự án.";
    if (!values.scopeCorrectionConfirmed) errors.scopeCorrectionConfirmed = "Vui lòng xác nhận hiệu chỉnh phạm vi.";
    if (!values.scopeVerificationNote?.trim()) errors.scopeVerificationNote = "Vui lòng nhập lý do hiệu chỉnh phạm vi.";
  }
  // OutOfScope severity is derived from the published SLA definition.
  if (state !== "OutOfScope" && values.severityId === undefined) {
    errors.severityId = "Vui lòng chọn mức độ nghiêm trọng từ danh sách cấu hình.";
  }
  if (!values.priority) errors.priority = "Vui lòng chọn mức ưu tiên.";
  if (!values.ticketType) errors.ticketType = "Vui lòng chọn loại phiếu.";
  return errors;
};
