import type { EmailTemplateType } from "../models/emailTemplate";
import type { FormFieldType } from "../models/formField";
import type {
  FormScopeType,
  FormTemplateAction,
  IFormTemplateVersion,
  TemplateStatus,
} from "../models/formTemplate";

const ACTION_LABELS: Readonly<Record<FormTemplateAction, string>> = {
  Create: "Tạo mới",
  Update: "Cập nhật",
  Resolve: "Xử lý",
  Close: "Đóng yêu cầu",
  Escalate: "Chuyển cấp",
  Approve: "Phê duyệt",
};

const SCOPE_LABELS: Readonly<Record<FormScopeType, string>> = {
  Default: "Mặc định",
  Customer: "Khách hàng",
  Project: "Dự án",
  TicketType: "Loại yêu cầu",
  Severity: "Mức độ nghiêm trọng",
  Status: "Trạng thái",
};

const STATUS_LABELS: Readonly<Record<TemplateStatus, string>> = {
  Draft: "Bản nháp",
  Published: "Đã phát hành",
  Archived: "Đã lưu trữ",
};

const FIELD_TYPE_LABELS: Readonly<Record<FormFieldType, string>> = {
  SingleLine: "Một dòng",
  MultipleLines: "Nhiều dòng",
  Choice: "Lựa chọn",
  MultiChoice: "Nhiều lựa chọn",
  Number: "Số",
  DateTime: "Ngày và giờ",
  YesNo: "Có/Không",
  User: "Người dùng",
  Url: "URL",
  AttachmentLink: "Liên kết tệp đính kèm",
};

const EMAIL_TYPE_LABELS: Readonly<Record<EmailTemplateType, string>> = {
  Acknowledgement: "Xác nhận tiếp nhận",
  Progress: "Cập nhật tiến độ",
  Resolution: "Kết quả xử lý",
  Closure: "Đóng yêu cầu",
  Escalation: "Chuyển cấp",
};

export const getFormActionLabel = (value: FormTemplateAction): string =>
  ACTION_LABELS[value];

export const getFormScopeLabel = (value: FormScopeType): string =>
  SCOPE_LABELS[value];

export const getTemplateStatusLabel = (value: TemplateStatus): string =>
  STATUS_LABELS[value];

export const getFormVersionLabel = (version: number): string =>
  version > 0 ? `Phiên bản ${version}` : "Phiên bản chưa xác định";

export const getFormTemplateVersionLabel = (
  template: Pick<IFormTemplateVersion, "status" | "version">,
): string => {
  if (template.status === "Draft") {
    return template.version > 0
      ? `Bản nháp từ ${getFormVersionLabel(template.version)}`
      : "Bản nháp chưa phát hành";
  }
  return getFormVersionLabel(template.version);
};

export const getFormFieldTypeLabel = (value: FormFieldType): string =>
  FIELD_TYPE_LABELS[value];

export const getEmailTemplateTypeLabel = (value: EmailTemplateType): string =>
  EMAIL_TYPE_LABELS[value];
