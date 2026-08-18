import {
  EmailTemplateService,
  FieldDefinitionService,
  FormResponseService,
  FormTemplateLifecycleService,
  RuntimeEmailTemplateService,
  RuntimeFormService,
  TemplatePreviewService,
  type IEmailTemplate,
  type IFormFieldDefinition,
  type IFormTemplateVersion,
  type IFrmRuntimeCapabilities,
} from "@features/dynamicForms";
import FakeFrmAuthorizationPort, {
  type IFrmTestActor,
} from "./FakeFrmAuthorizationPort";
import FakeFrmScopeCatalogPort from "./FakeFrmScopeCatalogPort";
import InMemoryEmailTemplateRepository from "./InMemoryEmailTemplateRepository";
import InMemoryFormResponseRepository from "./InMemoryFormResponseRepository";
import InMemoryFormTemplateRepository from "./InMemoryFormTemplateRepository";

const FORM_TEMPLATES: IFormTemplateVersion[] = [
  {
    id: 1,
    templateCode: "CLOSE-DEFAULT",
    name: "Biểu mẫu đóng yêu cầu mặc định",
    action: "Close",
    scope: { type: "Default" },
    priority: 100,
    version: 0,
    revisionLabel: "2.0",
    status: "Draft",
  },
  {
    id: 2,
    templateCode: "RESOLVE-DEFAULT",
    name: "Biểu mẫu xử lý mặc định",
    action: "Resolve",
    scope: { type: "Default" },
    priority: 100,
    version: 1,
    revisionLabel: "1.0",
    status: "Published",
  },
];

const CLOSE_FIELDS: IFormFieldDefinition[] = [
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

const FORM_FIELDS: Record<string, IFormFieldDefinition[]> = {
  "CLOSE-DEFAULT": CLOSE_FIELDS,
  "RESOLVE-DEFAULT": [{
    fieldCode: "ResolutionDetails",
    label: "Chi tiết xử lý",
    type: "MultipleLines",
    required: true,
    displayOrder: 1,
  }],
};

const EMAIL_TEMPLATES: IEmailTemplate[] = [
  {
    id: 1,
    name: "Xác nhận tiếp nhận mặc định",
    templateType: "Acknowledgement",
    status: "Published",
    scope: { type: "Default" },
    priority: 100,
    subject: "Đã tiếp nhận yêu cầu {{TicketNumber}}",
    body: "Đã tiếp nhận {{Summary}}. Trạng thái hiện tại: {{Status}}.",
  },
  {
    id: 2,
    name: "Cập nhật tiến độ mặc định",
    templateType: "Progress",
    status: "Draft",
    scope: { type: "Default" },
    priority: 100,
    subject: "Cập nhật tiến độ yêu cầu {{TicketNumber}}",
    body: "{{Summary}} - {{Status}}",
  },
  {
    id: 3,
    name: "Thông báo xử lý mặc định",
    templateType: "Resolution",
    status: "Draft",
    scope: { type: "Default" },
    priority: 100,
    subject: "Yêu cầu {{TicketNumber}} đã được xử lý",
    body: "{{Resolution}}",
  },
  {
    id: 4,
    name: "Thông báo đóng mặc định",
    templateType: "Closure",
    status: "Draft",
    scope: { type: "Default" },
    priority: 100,
    subject: "Yêu cầu {{TicketNumber}} đã được đóng",
    body: "{{RootCause}}\n{{Workaround}}\n{{Resolution}}",
  },
  {
    id: 5,
    name: "Cảnh báo chuyển cấp mặc định",
    templateType: "Escalation",
    status: "Draft",
    scope: { type: "Default" },
    priority: 100,
    subject: "Yêu cầu {{TicketNumber}} đã được chuyển cấp",
    body: "Cấp {{EscalationLevel}}: {{EscalationReason}}",
  },
];

const clone = <T>(value: T): T =>
  JSON.parse(JSON.stringify(value)) as T;

const TEST_CAPABILITIES: IFrmRuntimeCapabilities = {
  canPersistAudit: false,
  canPublishTemplates: true,
};

export const createFrmTestRuntime = (
  actor: IFrmTestActor,
  capabilities: IFrmRuntimeCapabilities = TEST_CAPABILITIES,
) => {
  const authorization = new FakeFrmAuthorizationPort(actor);
  const scopes = new FakeFrmScopeCatalogPort();
  const templates = new InMemoryFormTemplateRepository(
    clone(FORM_TEMPLATES),
    clone(FORM_FIELDS),
  );
  const emails = new InMemoryEmailTemplateRepository(
    clone(EMAIL_TEMPLATES),
  );
  const responses = new InMemoryFormResponseRepository();

  return {
    authorization,
    emailService: new EmailTemplateService(
      emails,
      authorization,
      scopes,
      capabilities,
    ),
    formTemplateRepository: templates,
    fieldService: new FieldDefinitionService(templates, authorization),
    lifecycleService: new FormTemplateLifecycleService(
      templates,
      authorization,
      scopes,
      capabilities,
    ),
    previewService: new TemplatePreviewService(),
    responseService: new FormResponseService(templates, responses),
    runtimeEmailService: new RuntimeEmailTemplateService(emails),
    runtimeService: new RuntimeFormService(templates, authorization),
  };
};

export type { IFrmTestActor } from "./FakeFrmAuthorizationPort";
