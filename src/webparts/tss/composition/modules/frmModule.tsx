import * as React from "react";

import { PageState } from "@core/ui/page/PageState";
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
): ITssPageModule<FrmRouteKey> => {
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
        />
      ),
      frmTemplatePreview: (
        <TemplatePreviewRoutePage
          fieldService={services.fieldService}
          lifecycleService={services.lifecycleService}
          previewService={services.previewService}
        />
      ),
    },
  };
};
