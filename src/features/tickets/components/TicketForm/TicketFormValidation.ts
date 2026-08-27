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

  if (!values.serial.trim()) errors.serial = "Vui lòng nhập số sê-ri thiết bị.";
  // Customer/Project/Device are optional by the new create contract. Scope
  // consistency is checked again by the command service before persistence.
  if (values.scopeStatus === "OutOfScope") {
    if (values.customerId !== undefined) errors.customerId = "Số sê-ri ngoài phạm vi không được gắn Khách hàng.";
    if (values.supportProjectId !== undefined || values.projectId !== undefined) {
      errors.supportProjectId = "Số sê-ri ngoài phạm vi không được gắn Dự án.";
    }
    if (values.deviceId !== undefined) errors.deviceId = "Số sê-ri ngoài phạm vi không được gắn Thiết bị.";
  } else if (values.scopeStatus === "NeedsReview" && values.supportProjectId === undefined && values.projectId === undefined) {
    errors.supportProjectId = "Vui lòng chọn Dự án liên kết với thiết bị.";
  }
  // OutOfScope severity is derived from the published SLA definition.
  if (values.scopeStatus !== "OutOfScope" && values.severityId === undefined) {
    errors.severityId = "Vui lòng chọn mức độ nghiêm trọng từ danh sách cấu hình.";
  }
  if (!values.priority) errors.priority = "Vui lòng chọn mức ưu tiên.";
  if (!values.ticketType) errors.ticketType = "Vui lòng chọn loại phiếu.";
  return errors;
};
