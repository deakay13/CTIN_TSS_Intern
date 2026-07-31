import type {
  IEmailTemplateVersion,
  IFormFieldDefinition,
  IFormTemplateVersion,
} from "@features/dynamicForms";
import { getTemplateCodeVersionKey } from "@features/dynamicForms/services/policies/templateVersionPolicy";

export const MOCK_RECOGNIZED_SCOPE_KEYS: Readonly<Record<string, readonly string[]>> = {
  Default: [],
  Project: ["MOCK-PRJ-01"],
  Customer: ["MOCK-CUS-01"],
  TicketType: ["MOCK-TICKET-TYPE"],
  Severity: ["TEST-SEVERITY"],
  Status: ["MOCK-STATUS"],
};

export const INITIAL_MOCK_FORM_TEMPLATES: readonly IFormTemplateVersion[] = [
  {
    templateCode: "TMP01",
    name: "Mẫu tiếp nhận sự cố kỹ thuật",
    action: "Create",
    scope: { type: "Default" },
    priority: 100,
    version: 1,
    status: "Published",
    effectiveFrom: "2026-01-01T00:00:00.000Z",
  },
  {
    templateCode: "TMP01",
    name: "Mẫu tiếp nhận sự cố kỹ thuật (Bản nháp v2)",
    action: "Create",
    scope: { type: "Default" },
    priority: 100,
    version: 2,
    status: "Draft",
  },
  {
    templateCode: "TMP02",
    name: "Mẫu xử lý sự cố hạ tầng mạng",
    action: "Resolve",
    scope: { type: "Project", valueKey: "MOCK-PRJ-01" },
    priority: 50,
    version: 1,
    status: "Published",
    effectiveFrom: "2026-01-01T00:00:00.000Z",
  },
];

const TMP01_FIELDS: readonly IFormFieldDefinition[] = [
  {
    fieldCode: "SystemCode",
    label: "Mã hệ thống bị ảnh hưởng",
    type: "SingleLine",
    required: true,
    displayOrder: 1,
    helpText: "Nhập mã định danh của hệ thống phát sinh lỗi",
  },
  {
    fieldCode: "ImpactDescription",
    label: "Mô tả chi tiết ảnh hưởng",
    type: "MultipleLines",
    required: true,
    displayOrder: 2,
  },
  {
    fieldCode: "EnvironmentType",
    label: "Môi trường xảy ra sự cố",
    type: "Choice",
    required: true,
    displayOrder: 3,
    choices: ["Staging", "Production", "Development"],
    defaultValue: "Production",
  },
  {
    fieldCode: "UserCount",
    label: "Số lượng người dùng bị ảnh hưởng",
    type: "Number",
    required: false,
    displayOrder: 4,
    validation: { min: 1, max: 10000 },
  },
  {
    fieldCode: "IncidentTime",
    label: "Thời điểm ghi nhận sự cố",
    type: "DateTime",
    required: false,
    displayOrder: 5,
  },
  {
    fieldCode: "IsCriticalService",
    label: "Có thuộc dịch vụ trọng yếu không?",
    type: "YesNo",
    required: false,
    displayOrder: 6,
    defaultValue: false,
  },
];

const TMP02_FIELDS: readonly IFormFieldDefinition[] = [
  {
    fieldCode: "ResolutionSummary",
    label: "Tóm tắt giải pháp xử lý",
    type: "MultipleLines",
    required: true,
    displayOrder: 1,
  },
  {
    fieldCode: "RootCauseCategory",
    label: "Phân loại nguyên nhân gốc",
    type: "Choice",
    required: true,
    displayOrder: 2,
    choices: ["Hardware", "Software", "Network", "Configuration"],
  },
  {
    fieldCode: "DowntimeMinutes",
    label: "Thời gian ngưng trệ (Phút)",
    type: "Number",
    required: false,
    displayOrder: 3,
    validation: { min: 0 },
  },
];

export const INITIAL_MOCK_FORM_FIELDS: Readonly<Record<string, readonly IFormFieldDefinition[]>> = {
  [getTemplateCodeVersionKey("TMP01", 1)]: TMP01_FIELDS,
  [getTemplateCodeVersionKey("TMP01", 2)]: TMP01_FIELDS,
  [getTemplateCodeVersionKey("TMP02", 1)]: TMP02_FIELDS,
};

export const INITIAL_MOCK_EMAIL_TEMPLATES: readonly IEmailTemplateVersion[] = [
  {
    templateType: "Acknowledgement",
    version: 1,
    status: "Published",
    scope: { type: "Default" },
    priority: 100,
    subject: "Xác nhận tiếp nhận yêu cầu {{TicketNumber}}",
    body: "Hệ thống đã tiếp nhận yêu cầu {{TicketNumber}} ({{Summary}}). Trạng thái hiện tại: {{Status}}.",
  },
  {
    templateType: "Resolution",
    version: 1,
    status: "Draft",
    scope: { type: "Project", valueKey: "MOCK-PRJ-01" },
    priority: 50,
    subject: "Yêu cầu {{TicketNumber}} thuộc dự án MOCK-PRJ-01 đã được xử lý",
    body: "Chi tiết giải pháp xử lý: {{ResolutionSummary}}",
  },
  {
    templateType: "Escalation",
    version: 1,
    status: "Draft",
    scope: { type: "Severity", valueKey: "TEST-SEVERITY" },
    priority: 10,
    subject: "Cảnh báo chuyển cấp cho yêu cầu {{TicketNumber}}",
    body: "Yêu cầu {{TicketNumber}} được chuyển lên Cấp {{EscalationLevel}}. Lý do: {{EscalationReason}}",
  },
];
