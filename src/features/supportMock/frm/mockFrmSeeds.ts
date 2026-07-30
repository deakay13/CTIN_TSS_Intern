import type { IEmailTemplateVersion } from "@features/dynamicForms/models/emailTemplate";
import type { IFormFieldDefinition } from "@features/dynamicForms/models/formField";
import type { IFormTemplateVersion } from "@features/dynamicForms/models/formTemplate";

export const MOCK_FORM_TEMPLATES: readonly IFormTemplateVersion[] = [
  {
    templateCode: "CLOSE-DEFAULT",
    name: "Biểu mẫu đóng yêu cầu mặc định",
    action: "Close",
    scope: { type: "Default" },
    priority: 100,
    version: 1,
    status: "Published",
  },
  {
    templateCode: "CLOSE-DEFAULT",
    name: "Biểu mẫu đóng yêu cầu mặc định",
    action: "Close",
    scope: { type: "Default" },
    priority: 100,
    version: 2,
    status: "Draft",
  },
  {
    templateCode: "RESOLVE-DEFAULT",
    name: "Biểu mẫu xử lý mặc định",
    action: "Resolve",
    scope: { type: "Default" },
    priority: 100,
    version: 1,
    status: "Published",
  },
  {
    templateCode: "ESCALATE-DEFAULT",
    name: "Biểu mẫu chuyển cấp mặc định",
    action: "Escalate",
    scope: { type: "Default" },
    priority: 100,
    version: 1,
    status: "Published",
  },
];

const CLOSE_FIELDS: readonly IFormFieldDefinition[] = [
  {
    fieldCode: "RootCause",
    label: "Nguyên nhân gốc",
    type: "MultipleLines",
    required: true,
    displayOrder: 1,
  },
  {
    fieldCode: "Workaround",
    label: "Giải pháp tạm thời",
    type: "MultipleLines",
    required: true,
    displayOrder: 2,
  },
  {
    fieldCode: "CustomerConfirmed",
    label: "Khách hàng xác nhận",
    type: "YesNo",
    required: false,
    displayOrder: 3,
  },
];

export const MOCK_FORM_FIELDS: Readonly<Record<string, readonly IFormFieldDefinition[]>> = {
  "CLOSE-DEFAULT::1": CLOSE_FIELDS,
  "CLOSE-DEFAULT::2": CLOSE_FIELDS,
  "RESOLVE-DEFAULT::1": [
    {
      fieldCode: "ResolutionDetails",
      label: "Chi tiết xử lý",
      type: "MultipleLines",
      required: true,
      displayOrder: 1,
    },
  ],
  "ESCALATE-DEFAULT::1": [
    {
      fieldCode: "EscalationReason",
      label: "Lý do chuyển cấp",
      type: "MultipleLines",
      required: true,
      displayOrder: 1,
    },
  ],
};

export const MOCK_EMAIL_TEMPLATES: readonly IEmailTemplateVersion[] = [
  {
    templateType: "Acknowledgement",
    version: 1,
    status: "Published",
    subject: "Đã tiếp nhận yêu cầu {{TicketNumber}}",
    body: "Đã tiếp nhận {{Summary}}. Trạng thái hiện tại: {{Status}}.",
  },
  {
    templateType: "Progress",
    version: 1,
    status: "Draft",
    subject: "Cập nhật tiến độ yêu cầu {{TicketNumber}}",
    body: "{{Summary}} - {{Status}}",
  },
  {
    templateType: "Resolution",
    version: 1,
    status: "Draft",
    subject: "Yêu cầu {{TicketNumber}} đã được xử lý",
    body: "{{ResolutionSummary}}",
  },
  {
    templateType: "Closure",
    version: 1,
    status: "Draft",
    subject: "Yêu cầu {{TicketNumber}} đã được đóng",
    body: "{{ClosureEvidence}}",
  },
  {
    templateType: "Escalation",
    version: 1,
    status: "Draft",
    subject: "Yêu cầu {{TicketNumber}} đã được chuyển cấp",
    body: "Cấp {{EscalationLevel}}: {{EscalationReason}}",
  },
];
