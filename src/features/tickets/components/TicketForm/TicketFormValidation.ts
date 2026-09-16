import type { ITicketFormValues } from "./TicketForm";
import { isInvalidTicketSerial, ticketTypeAllowsMissingSerial } from "@features/supportCore";

export type TicketFormField = keyof ITicketFormValues;
export type TicketFormErrors = Partial<Record<TicketFormField, string>>;

const REQUESTER_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Pure intake validation; catalog and serial resolver errors are supplied by injected integrations. */
export const validateTicketForm = (
  values: ITicketFormValues,
): TicketFormErrors => {
  const errors: TicketFormErrors = {};
  if (!values.summary.trim()) errors.summary = "Vui lòng nhập tiêu đề yêu cầu.";
  if (!values.description?.trim()) errors.description = "Vui lòng nhập mô tả yêu cầu.";
  if (!values.requesterEmail.trim() && !values.requesterName?.trim()) {
    errors.requesterEmail = "Vui lòng nhập email hoặc tên người yêu cầu.";
  } else if (values.requesterEmail.trim() && !REQUESTER_EMAIL_PATTERN.test(values.requesterEmail.trim())) {
    errors.requesterEmail = "Email người yêu cầu không đúng định dạng.";
  }
  if (values.source === "Email" && !values.requesterEmail.trim()) {
    errors.requesterEmail = "Kênh tiếp nhận đã chọn yêu cầu phải có email người yêu cầu.";
  }
  if (!values.source) errors.source = "Vui lòng chọn kênh tiếp nhận.";

  const serial = values.serial.trim();
  const serialIsOptional = ticketTypeAllowsMissingSerial(values.ticketType);
  if (!serial && !serialIsOptional) errors.serial = "Vui lòng nhập số sê-ri thiết bị.";
  else if (serial && isInvalidTicketSerial(serial)) errors.serial = "Số sê-ri không hợp lệ. Không được dùng N/A, NA, Unknown hoặc Test.";
  if (!serial && serialIsOptional) {
    if (values.customerId === undefined) {
      errors.customerId = "Vui lòng chọn Khách hàng khi tạo Ticket Phần mềm/Dịch vụ không có số sê-ri.";
    }
    if (values.supportProjectId === undefined && values.projectId === undefined) {
      errors.supportProjectId = "Vui lòng chọn Dự án khi tạo Ticket Phần mềm/Dịch vụ không có số sê-ri.";
    }
  }
  const state = values.scopeResolutionState || (values.scopeStatus === "InScope" ? "Matched" : values.scopeStatus);
  if (!serial && serialIsOptional && state === "OutOfScope") {
    errors.scopeResolutionState = "Ticket Phần mềm/Dịch vụ không có số sê-ri phải chọn Khách hàng và Dự án trong phạm vi hỗ trợ.";
  }
  // Customer/Project/Device are optional by the create contract. Canonical
  // lookup consistency is checked again by the command service.
  if (state === "OutOfScope") {
    // An OutOfScope Ticket may optionally keep an existing Customer link. The
    // Project and Device remain unset until the later detail correction flow.
    if (values.supportProjectId !== undefined || values.projectId !== undefined) {
      errors.supportProjectId = "Ticket ngoài phạm vi phải để trống Dự án ở bước tạo.";
    }
    if (values.deviceId !== undefined) errors.deviceId = "Ticket ngoài phạm vi phải để trống Thiết bị ở bước tạo.";
  } else if (state === "NeedsReview" && values.supportProjectId === undefined && values.projectId === undefined) {
    errors.supportProjectId = "Vui lòng chọn Dự án liên kết với thiết bị.";
  } else if (state === "Corrected") {
    if (values.supportProjectId === undefined && values.projectId === undefined) errors.supportProjectId = "Vui lòng chọn Dự án để hiệu chỉnh phạm vi.";
    if (values.customerId === undefined) errors.customerId = "Vui lòng chọn Khách hàng phù hợp với Dự án.";
    errors.scopeResolutionState = "Ticket đã hiệu chỉnh chỉ được cập nhật tại màn hình chi tiết.";
  }
  // OutOfScope severity is derived from the published SLA definition.
  if (state !== "OutOfScope" && values.severityId === undefined) {
    errors.severityId = "Vui lòng chọn mức độ nghiêm trọng từ danh sách cấu hình.";
  }
  if (!values.priority) errors.priority = "Vui lòng chọn mức ưu tiên.";
  if (!values.ticketType) errors.ticketType = "Vui lòng chọn loại phiếu.";
  return errors;
};
