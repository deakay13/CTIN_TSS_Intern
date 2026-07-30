import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ICurrentUser } from "@core/models";
import {
  EmailTemplateService,
  FieldDefinitionService,
  FormResponseService,
  FormTemplateLifecycleService,
  FRM_SHAREPOINT_CAPABILITIES,
  RuntimeFormService,
  TemplatePreviewService,
} from "@features/dynamicForms";
import SharePointEmailTemplateRepository from
  "@features/dynamicForms/repositories/SharePointEmailTemplateRepository";
import SharePointFormResponseRepository from
  "@features/dynamicForms/repositories/SharePointFormResponseRepository";
import SharePointFormTemplateRepository from
  "@features/dynamicForms/repositories/SharePointFormTemplateRepository";
import SharePointFrmAuthorizationPort from
  "@features/dynamicForms/repositories/SharePointFrmAuthorizationPort";
import SharePointFrmScopeCatalogPort from
  "@features/dynamicForms/repositories/SharePointFrmScopeCatalogPort";

interface IFrmServices {
  emailService: EmailTemplateService;
  fieldService: FieldDefinitionService;
  lifecycleService: FormTemplateLifecycleService;
  previewService: TemplatePreviewService;
  responseService: FormResponseService;
  runtimeService: RuntimeFormService;
}

export interface ISharePointFrmRuntime {
  status: "loading" | "ready" | "error";
  error?: string;
  services?: IFrmServices;
  retry(): void;
}

export const useSharePointFrmRuntime = (
  context: WebPartContext,
  currentUser: ICurrentUser,
): ISharePointFrmRuntime => {
  const [attempt, setAttempt] = React.useState(0);
  const [state, setState] = React.useState<
    Omit<ISharePointFrmRuntime, "retry">
  >({ status: "loading" });

  const dependencies = React.useMemo(() => {
    const authorization = new SharePointFrmAuthorizationPort(context);
    const templates = new SharePointFormTemplateRepository(context);
    const responses = new SharePointFormResponseRepository(context);
    const emails = new SharePointEmailTemplateRepository(context);
    const scopes = new SharePointFrmScopeCatalogPort(context);
    return { authorization, emails, responses, scopes, templates };
  }, [context]);

  React.useEffect(() => {
    let active = true;
    setState({ status: "loading" });
    void dependencies.authorization.load(currentUser.email)
      .then(() => {
        if (!active) return;
        setState({
          status: "ready",
          services: {
            emailService: new EmailTemplateService(
              dependencies.emails,
              dependencies.authorization,
              FRM_SHAREPOINT_CAPABILITIES,
            ),
            fieldService: new FieldDefinitionService(
              dependencies.templates,
              dependencies.authorization,
            ),
            lifecycleService: new FormTemplateLifecycleService(
              dependencies.templates,
              dependencies.authorization,
              dependencies.scopes,
              FRM_SHAREPOINT_CAPABILITIES,
            ),
            previewService: new TemplatePreviewService(),
            responseService: new FormResponseService(
              dependencies.templates,
              dependencies.responses,
            ),
            runtimeService: new RuntimeFormService(
              dependencies.templates,
              dependencies.authorization,
            ),
          },
        });
      })
      .catch(() => {
        if (!active) return;
        setState({
          status: "error",
          error: "Không thể xác minh quyền truy cập FRM từ SharePoint.",
        });
      });
    return () => {
      active = false;
    };
  }, [attempt, currentUser.email, dependencies]);

  const retry = React.useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  return { ...state, retry };
};

