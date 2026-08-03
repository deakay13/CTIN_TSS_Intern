import type {
  EmailTemplateService,
  FieldDefinitionService,
  FormResponseService,
  FormTemplateLifecycleService,
  RuntimeFormService,
  TemplatePreviewService,
} from "@features/dynamicForms";

export type FrmRuntimeMode = "mock" | "sharepoint";

export interface IFrmServices {
  emailService: EmailTemplateService;
  fieldService: FieldDefinitionService;
  lifecycleService: FormTemplateLifecycleService;
  previewService: TemplatePreviewService;
  responseService: FormResponseService;
  runtimeService: RuntimeFormService;
}

export interface IFrmRuntime {
  mode: FrmRuntimeMode;
  status: "loading" | "ready" | "error";
  error?: string;
  services?: IFrmServices;
  retry(): void;
}
