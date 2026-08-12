import * as React from "react";

import {
  EmailTemplatePage,
  FormTemplateCatalogPage,
  FormTemplateDesignerRoutePage,
  TemplatePreviewRoutePage,
} from "@features/dynamicForms";
import type { TssRuntime } from "@features/supportRuntime/useTssRuntime";
import { combineTssPageModules } from "../../../../../src/webparts/tss/composition/combineTssPageModules";
import { useFrmPageModule } from "../../../../../src/webparts/tss/composition/modules/frmModule";
import { FRM_APP_ROUTES } from "../../../../../src/webparts/tss/routing/routes";
import { FRM_ROUTE_DEFINITIONS } from "@features/dynamicForms/routes/frmRouteDefinitions";

const service = {};
const runtime = {
  frm: {
    status: "ready",
    mode: "sharepoint",
    authorization: { can: () => true },
    services: {
      emailService: service,
      fieldService: service,
      lifecycleService: service,
      previewService: service,
    },
  },
} as unknown as TssRuntime;

describe("useFrmPageModule", () => {
  it("registers one page element for every FRM application route", () => {
    const module = useFrmPageModule(runtime);
    const pages = combineTssPageModules([module], FRM_APP_ROUTES);

    expect(pages.map((page) => page.route.key)).toEqual([
      "frmTemplates",
      "frmTemplateDesigner",
      "frmEmailTemplates",
      "frmTemplatePreview",
    ]);
  });

  it("maps each route to the correct FRM page component", () => {
    const pages = useFrmPageModule(runtime).pages as Record<
      string,
      React.ReactElement
    >;

    expect(pages.frmTemplates.type).toBe(FormTemplateCatalogPage);
    expect(pages.frmTemplateDesigner.type)
      .toBe(FormTemplateDesignerRoutePage);
    expect(pages.frmEmailTemplates.type).toBe(EmailTemplatePage);
    expect(pages.frmTemplatePreview.type).toBe(TemplatePreviewRoutePage);
  });

  it("does not expose a mock Ticket query to FRM preview", () => {
    const mockRuntime = {
      ...runtime,
      frm: { ...runtime.frm, mode: "mock" },
      platform: {
        ticketUiRuntime: {
          queryService: {},
          actor: {},
        },
      },
    } as unknown as TssRuntime;

    const pages = useFrmPageModule(mockRuntime).pages as Record<
      string,
      React.ReactElement
    >;
    expect(pages.frmEmailTemplates.props.ticketSamples).toBeUndefined();
    expect(pages.frmTemplatePreview.props.ticketSamples).toBeUndefined();
  });

  it("exposes only the FRM catalog in global navigation", () => {
    expect(FRM_ROUTE_DEFINITIONS.filter((route) => route.navigable).map((route) => route.key))
      .toEqual(["frmTemplates"]);
  });
});
