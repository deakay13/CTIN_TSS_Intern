import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_DATA_SOURCE } from "@config/EnvConfig";
import { AccessDenied } from "@core/ui/AccessDenied";
import { PageState } from "@core/ui/page/PageState";
import { formatSupportDataAccessMessage } from "@features/supportCore";
import SharePointFrmTicketSampleQueryAdapter from "@features/supportRuntime/modules/SharePointFrmTicketSampleQueryAdapter";
import {
  EmailTemplatePage,
  FormTemplateCatalogPage,
  FormTemplateDesignerRoutePage,
  TemplatePreviewRoutePage,
} from "@features/dynamicForms";
import type { IFrmRouteDefinition } from "@features/dynamicForms/routes/frmRouteDefinitions";
import type { TssRuntime } from "@features/supportRuntime/useTssRuntime";
import type { ITssPageModule } from "../combineTssPageModules";

type FrmRouteKey = IFrmRouteDefinition["key"];

export const useFrmPageModule = (
  runtime: TssRuntime,
  context: WebPartContext = {} as WebPartContext,
): ITssPageModule<FrmRouteKey> => {
  const ticketUiRuntime = runtime.platform?.ticketUiRuntime;
  const usesLiveTicketData = String(ENV_TSS_DATA_SOURCE).trim().toLowerCase() === "sharepoint";
  const ticketSamples = usesLiveTicketData &&
    runtime.frm.mode === "sharepoint" &&
    ticketUiRuntime
    ? new SharePointFrmTicketSampleQueryAdapter(
      ticketUiRuntime.queryService,
      ticketUiRuntime.actor,
      context,
    )
    : undefined;
  if (runtime.frm.status !== "ready" || !runtime.frm.services) {
    const defaultError = runtime.frm.mode === "mock"
      ? "Không thể kết nối dữ liệu FRM."
      : "Không thể kết nối dữ liệu FRM từ SharePoint.";
    const state = runtime.frm.status === "loading"
      ? <PageState kind="loading" message="Đang kết nối dữ liệu FRM..." />
      : (
        <PageState
          kind="error"
          message={runtime.frm.error || defaultError}
          action={{ label: "Thử lại", onClick: runtime.frm.retry }}
        />
      );
    return {
      key: "frm",
      pages: {
        frmTemplates: state,
        frmTemplateDesigner: state,
        frmEmailTemplates: state,
        frmTemplatePreview: state,
      },
    };
  }
  const services = runtime.frm.services;
  const canManageFrm = runtime.frm.authorization?.can("ViewTemplates") === true;
  if (!canManageFrm) {
    const accessDenied = (
      <AccessDenied
        resourceCode="FRM"
        message={formatSupportDataAccessMessage("Biểu mẫu")}
      />
    );
    const emailAccessDenied = (
      <AccessDenied
        resourceCode="FRM_EMAIL"
        message={formatSupportDataAccessMessage("Mẫu email")}
      />
    );
    return {
      key: "frm",
      pages: {
        frmTemplates: accessDenied,
        frmTemplateDesigner: accessDenied,
        frmEmailTemplates: emailAccessDenied,
        frmTemplatePreview: accessDenied,
      },
    };
  }

  return {
    key: "frm",
    pages: {
      frmTemplates: (
        <FormTemplateCatalogPage service={services.lifecycleService} />
      ),
      frmTemplateDesigner: (
        <FormTemplateDesignerRoutePage
          fieldService={services.fieldService}
          lifecycleService={services.lifecycleService}
        />
      ),
      frmEmailTemplates: (
        <EmailTemplatePage
          service={services.emailService}
          previewService={services.previewService}
          ticketSamples={ticketSamples}
        />
      ),
      frmTemplatePreview: (
        <TemplatePreviewRoutePage
          fieldService={services.fieldService}
          lifecycleService={services.lifecycleService}
          previewService={services.previewService}
          ticketSamples={ticketSamples}
        />
      ),
    },
  };
};
