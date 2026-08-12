import type {
  EmailTemplateService,
  FieldDefinitionService,
  FormResponseService,
  FormTemplateLifecycleService,
  RuntimeEmailTemplateService,
  RuntimeFormService,
  TemplatePreviewService,
} from "@features/dynamicForms";
import type { IFrmAuthorizationPort } from "@features/dynamicForms";

export type FrmRuntimeMode = "mock" | "sharepoint";

export interface IFrmServices {
  emailService: EmailTemplateService;
  fieldService: FieldDefinitionService;
  lifecycleService: FormTemplateLifecycleService;
  previewService: TemplatePreviewService;
  responseService: FormResponseService;
  runtimeEmailService: RuntimeEmailTemplateService;
  runtimeService: RuntimeFormService;
}

export interface IFrmRuntime {
  mode: FrmRuntimeMode;
  status: "loading" | "ready" | "error";
  error?: string;
  authorization?: IFrmAuthorizationPort;
  services?: IFrmServices;
  retry(): void;
}
