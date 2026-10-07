import type {
  IEmailTemplate,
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
    id: 1,
    templateCode: "TMP01",
    name: "Biểu mẫu tiếp nhận sự cố kỹ thuật",
    action: "Create",
    scope: { type: "Default" },
    priority: 100,
    version: 1,
    revisionLabel: "1.0",
    status: "Published",
    effectiveFrom: "2026-01-01T00:00:00.000Z",
  },
  {
    id: 2,
    templateCode: "TMP02",
    name: "Biểu mẫu xử lý sự cố hạ tầng mạng",
    action: "Resolve",
    scope: { type: "Project", valueKey: "MOCK-PRJ-01" },
    priority: 50,
    version: 1,
    revisionLabel: "1.0",
    status: "Published",
    effectiveFrom: "2026-01-01T00:00:00.000Z",
  },
  {
    id: 3,
    templateCode: "TMP-CLOSE",
    name: "Biểu mẫu đóng phiếu yêu cầu",
    action: "Close",
    scope: { type: "Default" },
    priority: 100,
    version: 1,
    revisionLabel: "1.0",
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
    fieldCode: "RootCause",
    label: "Nguyên nhân gốc",
    type: "MultipleLines",
    required: false,
    displayOrder: 1,
  },
  {
    fieldCode: "Workaround",
    label: "Giải pháp tạm thời",
    type: "MultipleLines",
    required: false,
    displayOrder: 2,
  },
  {
    fieldCode: "Resolution",
    label: "Giải pháp cuối cùng",
    type: "MultipleLines",
    required: true,
    displayOrder: 3,
  },
  {
    fieldCode: "RootCauseCategory",
    label: "Phân loại nguyên nhân gốc",
    type: "Choice",
    required: true,
    displayOrder: 4,
    choices: ["Hardware", "Software", "Network", "Configuration"],
  },
  {
    fieldCode: "DowntimeMinutes",
    label: "Thời gian ngưng trệ (Phút)",
    type: "Number",
    required: false,
    displayOrder: 5,
    validation: { min: 0 },
  },
];

const TMP03_FIELDS: readonly IFormFieldDefinition[] = [
  { fieldCode: "RootCause", label: "Nguyên nhân gốc", type: "MultipleLines", required: false, displayOrder: 1 },
  { fieldCode: "Workaround", label: "Giải pháp tạm thời", type: "MultipleLines", required: false, displayOrder: 2 },
  { fieldCode: "Resolution", label: "Giải pháp cuối cùng", type: "MultipleLines", required: true, displayOrder: 3 },
];

export const INITIAL_MOCK_FORM_FIELDS: Readonly<Record<string, readonly IFormFieldDefinition[]>> = {
  [getTemplateCodeVersionKey("TMP01", 1)]: TMP01_FIELDS,
  [getTemplateCodeVersionKey("TMP02", 1)]: TMP02_FIELDS,
  [getTemplateCodeVersionKey("TMP-CLOSE", 1)]: TMP03_FIELDS,
};

export const INITIAL_MOCK_EMAIL_TEMPLATES: readonly IEmailTemplate[] = [
  {
    id: 1,
    name: "Xác nhận tiếp nhận mặc định",
    templateType: "Acknowledgement",
    status: "Published",
    scope: { type: "Default" },
    priority: 100,
    subject: "Xác nhận tiếp nhận yêu cầu {{TicketNumber}}",
    body: "Hệ thống đã tiếp nhận yêu cầu {{TicketNumber}} ({{Summary}}). Trạng thái hiện tại: {{Status}}.",
  },
  {
    id: 2,
    name: "Thông báo xử lý dự án MOCK-PRJ-01",
    templateType: "Resolution",
    status: "Draft",
    scope: { type: "Project", valueKey: "MOCK-PRJ-01" },
    priority: 50,
    subject: "Yêu cầu {{TicketNumber}} thuộc dự án MOCK-PRJ-01 đã được xử lý",
    body: "Nguyên nhân: {{RootCause}}\nGiải pháp tạm thời: {{Workaround}}\nGiải pháp cuối cùng: {{Resolution}}",
  },
  {
    id: 3,
    name: "Thông báo đóng yêu cầu mặc định",
    templateType: "Closure",
    status: "Draft",
    scope: { type: "Default" },
    priority: 100,
    subject: "Yêu cầu {{TicketNumber}} đã được đóng",
    body: "Nguyên nhân: {{RootCause}}\nGiải pháp tạm thời: {{Workaround}}\nGiải pháp cuối cùng: {{Resolution}}",
  },
  {
    id: 4,
    name: "Cảnh báo chuyển cấp mức độ TEST-SEVERITY",
    templateType: "Escalation",
    status: "Draft",
    scope: { type: "Severity", valueKey: "TEST-SEVERITY" },
    priority: 10,
    subject: "Cảnh báo chuyển cấp cho yêu cầu {{TicketNumber}}",
    body: "Yêu cầu {{TicketNumber}} được chuyển lên Cấp {{EscalationLevel}}. Lý do: {{EscalationReason}}",
  },
];
