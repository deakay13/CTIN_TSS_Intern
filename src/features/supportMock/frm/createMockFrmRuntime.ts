import {
  EmailTemplateService,
  FieldDefinitionService,
  FormResponseService,
  FormTemplateLifecycleService,
  RuntimeFormService,
  TemplatePreviewService,
} from "@features/dynamicForms";
import MockEmailTemplateRepository from "./MockEmailTemplateRepository";
import MockFormResponseRepository from "./MockFormResponseRepository";
import MockFormTemplateRepository from "./MockFormTemplateRepository";
import {
  type IMockFrmActor,
  MockFrmAuthorizationPort,
  MockFrmScopeCatalogPort,
} from "./MockFrmAccess";
import MockFrmStore from "./MockFrmStore";

export interface IMockFrmRuntime {
  emailService: EmailTemplateService;
  fieldService: FieldDefinitionService;
  lifecycleService: FormTemplateLifecycleService;
  previewService: TemplatePreviewService;
  responseService: FormResponseService;
  runtimeService: RuntimeFormService;
  reset(): void;
}

export const createMockFrmRuntime = (
  actor: IMockFrmActor,
): IMockFrmRuntime => {
  const store = new MockFrmStore();
  const authorization = new MockFrmAuthorizationPort(actor);
  const scopeCatalog = new MockFrmScopeCatalogPort();
  const templates = new MockFormTemplateRepository(store);
  const responses = new MockFormResponseRepository(store);
  const emails = new MockEmailTemplateRepository(store);

  return {
    emailService: new EmailTemplateService(emails, authorization),
    fieldService: new FieldDefinitionService(templates, authorization),
    lifecycleService: new FormTemplateLifecycleService(
      templates,
      authorization,
      scopeCatalog,
    ),
    previewService: new TemplatePreviewService(),
    responseService: new FormResponseService(templates, responses),
    runtimeService: new RuntimeFormService(templates, authorization),
    reset: () => store.reset(),
  };
};
