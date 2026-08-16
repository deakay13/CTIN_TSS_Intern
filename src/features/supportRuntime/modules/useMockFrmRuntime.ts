import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ICurrentUser } from "@core/models";
import {
  EmailTemplateService,
  FieldDefinitionService,
  FormResponseService,
  FormTemplateLifecycleService,
  RuntimeEmailTemplateService,
  RuntimeFormService,
  TemplatePreviewService,
} from "@features/dynamicForms";
import { FRM_MOCK_CAPABILITIES } from "@features/dynamicForms/contracts/IFrmRuntimeCapabilities";
import MockEmailTemplateRepository from "@features/dynamicForms/repositories/mock/MockEmailTemplateRepository";
import MockFormResponseRepository from "@features/dynamicForms/repositories/mock/MockFormResponseRepository";
import MockFormTemplateRepository from "@features/dynamicForms/repositories/mock/MockFormTemplateRepository";
import MockFrmAuthorizationPort from "@features/dynamicForms/adapters/authorization/MockFrmAuthorizationPort";
import MockFrmScopeCatalogPort from "@features/dynamicForms/repositories/mock/MockFrmScopeCatalogPort";
import { MockFrmStore } from "@features/dynamicForms/repositories/mock/MockFrmStore";
import type { ILocationLike } from "./frmRuntimeEnvironment";
import { isLocalhostOrWorkbench } from "./frmRuntimeEnvironment";
import type { IFrmRuntime } from "./frmRuntimeTypes";

const getLocation = (): ILocationLike | undefined => {
  if (typeof window !== "undefined" && window.location) return window.location;
  return undefined;
};

export const useMockFrmRuntime = (
  _context: WebPartContext,
  _currentUser: ICurrentUser,
  location?: ILocationLike,
): IFrmRuntime => {
  const isLocal = isLocalhostOrWorkbench(location || getLocation());

  const services = React.useMemo(() => {
    if (!isLocal) return undefined;

    const store = new MockFrmStore();
    const authorization = new MockFrmAuthorizationPort();
    const templates = new MockFormTemplateRepository(store);
    const responses = new MockFormResponseRepository(store);
    const emails = new MockEmailTemplateRepository(store);
    const scopes = new MockFrmScopeCatalogPort();

    return {
      authorization,
      services: {
        emailService: new EmailTemplateService(
          emails,
          authorization,
          scopes,
          FRM_MOCK_CAPABILITIES,
        ),
        fieldService: new FieldDefinitionService(templates, authorization),
        lifecycleService: new FormTemplateLifecycleService(
          templates,
          authorization,
          scopes,
          FRM_MOCK_CAPABILITIES,
        ),
        previewService: new TemplatePreviewService(),
        responseService: new FormResponseService(templates, responses),
        runtimeEmailService: new RuntimeEmailTemplateService(emails),
        runtimeService: new RuntimeFormService(templates, authorization),
      },
    };
  }, [isLocal]);

  if (!isLocal || !services) {
    return {
      mode: "mock",
      status: "error",
      error: "FRM mock chỉ được phép chạy từ local Workbench.",
      retry: () => undefined,
    };
  }

  return {
    mode: "mock",
    status: "ready",
    authorization: services.authorization,
    services: services.services,
    retry: () => undefined,
  };
};
