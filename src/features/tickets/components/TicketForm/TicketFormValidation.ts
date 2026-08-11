import type { ITicketFormValues } from "./TicketForm";

export type TicketFormField = keyof ITicketFormValues;
export type TicketFormErrors = Partial<Record<TicketFormField, string>>;

const REQUESTER_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Pure intake validation; catalog and serial resolver errors are supplied by injected integrations. */
export const validateTicketForm = (values: ITicketFormValues): TicketFormErrors => {
  const errors: TicketFormErrors = {};
  if (!values.summary.trim()) errors.summary = "Vui lòng nhập tiêu đề yêu cầu.";
  if (!values.description?.trim()) errors.description = "Vui lòng nhập mô tả yêu cầu.";
  // The current live snapshot still marks TSS_Tickets.RequesterEmail as
  // required. Keep the domain type permissive, but do not allow a create
  // request that SharePoint cannot persist without migration.
  if (!values.requesterEmail.trim() && !values.requesterName?.trim()) {
    errors.requesterEmail = "Theo cấu hình SharePoint hiện tại, cần nhập email người yêu cầu.";
  } else if (values.requesterEmail.trim() && !REQUESTER_EMAIL_PATTERN.test(values.requesterEmail.trim())) {
    errors.requesterEmail = "Email người yêu cầu không đúng định dạng.";
  }
  if (values.source === "Email" && !values.requesterEmail.trim()) {
    errors.requesterEmail = "Kênh Email yêu cầu phải có email người yêu cầu.";
  }
  if (!values.source) errors.source = "Vui lòng chọn kênh tiếp nhận.";
  if (values.customerId === undefined) errors.customerId = "Vui lòng chọn khách hàng.";
  if (values.supportProjectId === undefined) errors.supportProjectId = "Vui lòng chọn dự án.";
  if (values.severityId === undefined) errors.severityId = "Vui lòng chọn mức độ nghiêm trọng từ danh sách cấu hình.";
  if (!values.priority) errors.priority = "Vui lòng chọn mức ưu tiên.";
  if (!values.ticketType) errors.ticketType = "Vui lòng chọn loại phiếu.";
  return errors;
};
