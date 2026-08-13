export type { IEmailTemplateRepository } from "./contracts/IEmailTemplateRepository";
export type {
  FrmPermission,
  IFrmAuthorizationPort,
} from "./contracts/IFrmAuthorizationPort";
export type {
  IFrmScopeCatalogPort,
  ISampleTicketOption,
} from "./contracts/IFrmScopeCatalogPort";
export type {
  IFrmTicketSample,
  ITicketSampleQueryInput,
  ITicketSampleQueryPort,
} from "./contracts/ITicketSampleQueryPort";
export { TicketSamplePicker } from "./components/TicketSamplePicker";
export {
  FRM_MOCK_CAPABILITIES,
  FRM_SHAREPOINT_CAPABILITIES,
  type IFrmRuntimeCapabilities,
} from "./contracts/IFrmRuntimeCapabilities";
export type { IFormResponseRepository } from "./contracts/IFormResponseRepository";
export type { IFormTemplateRepository } from "./contracts/IFormTemplateRepository";
export {
  EMAIL_TEMPLATE_TYPES,
  getEmailTemplateIdentity,
  getEmailTemplateKey,
  type EmailTemplateType,
  type EmailVariableValues,
  type IEmailTemplateIdentity,
  type IEmailTemplate,
  type IRenderedEmailTemplate,
  type IRenderedEmailTemplateChoice,
  type IRenderedEmailTemplateChoiceSet,
  type IRuntimeEmailTemplateContext,
  emailVariableValuesFromTicket,
} from "./models/emailTemplate";
export {
  FORM_FIELD_TYPES,
  type FormFieldType,
  type IFormFieldDefinition,
} from "./models/formField";
export {
  hasBlockingFindings,
  type FrmFindingSeverity,
  type IFrmFinding,
} from "./models/frmFinding";
export type {
  FormAnswers,
  FormAnswerValue,
  IFormResponse,
} from "./models/formResponse";
export {
  FORM_SCOPE_TYPES,
  FORM_TEMPLATE_ACTIONS,
  TEMPLATE_STATUSES,
  type FormScopeType,
  type FormTemplateAction,
  type IFormTemplateDraftInput,
  type IFormTemplateRevision,
  type IFormTemplateVersion,
  type TemplateStatus,
} from "./models/formTemplate";
export type {
  IResolvedRuntimeForm,
  IRuntimeFormContext,
  IRuntimeFormSubmission,
  IRuntimeFormSubmissionResult,
} from "./models/runtimeForm";
export { default as EmailTemplateService } from "./services/EmailTemplateService";
export { default as FieldDefinitionService } from "./services/FieldDefinitionService";
export { default as FormResponseService } from "./services/FormResponseService";
export { default as FormTemplateLifecycleService } from "./services/FormTemplateLifecycleService";
export { default as RuntimeFormService } from "./services/RuntimeFormService";
export { default as RuntimeEmailTemplateService } from "./services/RuntimeEmailTemplateService";
export { FrmTicketEmailTemplateRenderer } from "./adapters/FrmTicketEmailTemplateRenderer";
export { FrmTicketWorkflowFormGateway } from "./adapters/FrmTicketWorkflowFormGateway";
export { FrmTicketClosureFormGateway } from "./adapters/FrmTicketClosureFormGateway";
export {
  EMAIL_RUNTIME_SCOPE_PRECEDENCE,
  EmailTemplateResolutionError,
  resolveRuntimeEmailTemplate,
  selectRuntimeEmailTemplateCandidates,
  type IRuntimeEmailTemplateCandidates,
} from "./services/policies/runtimeEmailTemplateResolver";
export {
  default as TemplatePreviewService,
  type IEmailTemplatePreview,
} from "./services/TemplatePreviewService";
export {
  FRM_ROUTE_DEFINITIONS,
  type IFrmRouteDefinition,
} from "./routes/frmRouteDefinitions";
export { DynamicFieldRenderer } from "./components/DynamicFieldRenderer/DynamicFieldRenderer";
export { RuntimeForm } from "./components/DynamicFieldRenderer/RuntimeForm";
export { EmailTemplatePage } from "./pages/EmailTemplatePage";
export { FormTemplateCatalogPage } from "./pages/FormTemplateCatalogPage";
export {
  FormTemplateDesignerRoutePage,
} from "./pages/FormTemplateDesignerRoutePage";
export {
  TemplatePreviewRoutePage,
} from "./pages/TemplatePreviewRoutePage";
