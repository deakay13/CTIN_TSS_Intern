import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ICurrentUser } from "@core/models";
import { ENV_TSS_FRM_AUTH_MODE } from "@config/EnvConfig";
import { formatSupportDataAccessMessage } from "@features/supportCore";
import {
  EmailTemplateService,
  FieldDefinitionService,
  FormResponseService,
  FormTemplateLifecycleService,
  FRM_SHAREPOINT_CAPABILITIES,
  RuntimeEmailTemplateService,
  RuntimeFormService,
  TemplatePreviewService,
} from "@features/dynamicForms";
import SharePointEmailTemplateRepository from
  "@features/dynamicForms/repositories/SharePointEmailTemplateRepository";
import SharePointFormResponseRepository from
  "@features/dynamicForms/repositories/SharePointFormResponseRepository";
import SharePointFormTemplateRepository from
  "@features/dynamicForms/repositories/SharePointFormTemplateRepository";
import SharePointFrmScopeCatalogPort from
  "@features/dynamicForms/repositories/SharePointFrmScopeCatalogPort";
import type { IFrmAuthorizationPort } from "@features/dynamicForms/contracts/IFrmAuthorizationPort";

import FrmRbacAuthorizationPort from "./FrmRbacAuthorizationPort";
import type { IFrmRuntime } from "./frmRuntimeTypes";

class FailClosedFrmAuthorizationPort implements IFrmAuthorizationPort {
  public can(): boolean {
    return false;
  }
}

export const useSharePointFrmRuntime = (
  context: WebPartContext,
  currentUser: ICurrentUser,
): IFrmRuntime => {
  const [attempt, setAttempt] = React.useState(0);
  const [state, setState] = React.useState<
    Omit<IFrmRuntime, "mode" | "retry">
  >({ status: "loading" });

  const dependencies = React.useMemo(() => {
    const authMode = (ENV_TSS_FRM_AUTH_MODE || "real").trim().toLowerCase();
    const authorization = authMode === "real"
      ? new FrmRbacAuthorizationPort(context)
      : new FailClosedFrmAuthorizationPort();
    const templates = new SharePointFormTemplateRepository(context);
    const responses = new SharePointFormResponseRepository(context);
    const emails = new SharePointEmailTemplateRepository(context);
    const scopes = new SharePointFrmScopeCatalogPort(context);
    return { authMode, authorization, emails, responses, scopes, templates };
  }, [context]);

  React.useEffect(() => {
    let active = true;
    setState({ status: "loading" });
    if (dependencies.authMode !== "real") {
      setState({
        status: "error",
        error: "FRM production bị khóa: TSS_FRM_AUTH_MODE phải là real; không sử dụng authorization tạm thời.",
      });
      return () => { active = false; };
    }
    const authorization = dependencies.authorization as FrmRbacAuthorizationPort;
    void authorization.load(currentUser.email)
      .then(() => {
        if (!active) return;
        setState({
          status: "ready",
          authorization: dependencies.authorization,
          services: {
            emailService: new EmailTemplateService(
              dependencies.emails,
              dependencies.authorization,
              dependencies.scopes,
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
            runtimeEmailService: new RuntimeEmailTemplateService(
              dependencies.emails,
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
          error: formatSupportDataAccessMessage("Biểu mẫu"),
        });
      });
    return () => {
      active = false;
    };
  }, [attempt, currentUser.email, dependencies]);

  const retry = React.useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  return { mode: "sharepoint", ...state, retry };
};

