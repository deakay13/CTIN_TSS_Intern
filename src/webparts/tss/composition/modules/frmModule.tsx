import * as React from "react";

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
): ITssPageModule<FrmRouteKey> => ({
  key: "frm",
  pages: {
    frmTemplates: (
      <FormTemplateCatalogPage service={runtime.frm.lifecycleService} />
    ),
    frmTemplateDesigner: (
      <FormTemplateDesignerRoutePage
        fieldService={runtime.frm.fieldService}
        lifecycleService={runtime.frm.lifecycleService}
      />
    ),
    frmEmailTemplates: (
      <EmailTemplatePage
        service={runtime.frm.emailService}
        previewService={runtime.frm.previewService}
      />
    ),
    frmTemplatePreview: (
      <TemplatePreviewRoutePage
        fieldService={runtime.frm.fieldService}
        lifecycleService={runtime.frm.lifecycleService}
        previewService={runtime.frm.previewService}
      />
    ),
  },
});
