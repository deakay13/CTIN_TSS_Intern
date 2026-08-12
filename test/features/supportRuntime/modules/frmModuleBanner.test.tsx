import * as React from "react";
import { create, type ReactTestRenderer } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";
import { MessageBar } from "@fluentui/react";

import { useFrmPageModule } from "../../../../src/webparts/tss/composition/modules/frmModule";
import type { IFrmAuthorizationPort } from "@features/dynamicForms/contracts/IFrmAuthorizationPort";
import type { TssRuntime } from "@features/supportRuntime/useTssRuntime";

const createDummyRuntime = (overrides: Partial<TssRuntime["frm"]> = {}): TssRuntime =>
  ({
    frm: {
      mode: "mock",
      status: "ready",
      services: {
        emailService: {
          listTemplates: jest.fn().mockResolvedValue([]),
        } as any,
        fieldService: {} as any,
        lifecycleService: {
          listTemplates: jest.fn().mockResolvedValue([]),
        } as any,
        previewService: {} as any,
        responseService: {} as any,
        runtimeService: {} as any,
      },
      retry: () => undefined,
      ...overrides,
    },
  } as TssRuntime);

const TestHost: React.FC<{ page: React.ReactNode }> = ({ page }) => (
  <MemoryRouter>{page}</MemoryRouter>
);

describe("frmModule banner & mode composition", () => {
  const globalTarget = (typeof window !== "undefined" ? window : global) as any;

  beforeAll(() => {
    if (typeof globalTarget.setTimeout === "function" && !globalTarget.window) {
      globalTarget.window = globalTarget;
    }
  });

  it("does not render MessageBar mock banner on FRM routes (Mock banner removed)", () => {
    const runtime = createDummyRuntime({ mode: "mock" });
    const module = useFrmPageModule(runtime);

    const routes = [
      module.pages.frmTemplates,
      module.pages.frmTemplateDesigner,
      module.pages.frmEmailTemplates,
      module.pages.frmTemplatePreview,
    ];

    for (const pageElement of routes) {
      const root: ReactTestRenderer = create(<TestHost page={pageElement} />);
      const messageBars = root.root.findAllByType(MessageBar);
      expect(messageBars.length).toBe(0);
    }
  });

  it("does not render MessageBar banner when mode is 'sharepoint'", () => {
    const runtime = createDummyRuntime({ mode: "sharepoint" });
    const module = useFrmPageModule(runtime);

    const routes = [
      module.pages.frmTemplates,
      module.pages.frmTemplateDesigner,
      module.pages.frmEmailTemplates,
      module.pages.frmTemplatePreview,
    ];

    for (const pageElement of routes) {
      const root: ReactTestRenderer = create(<TestHost page={pageElement} />);
      const messageBars = root.root.findAllByType(MessageBar);
      expect(messageBars.length).toBe(0);
    }
  });

  it("renders PageState error without fallback when runtime has error in mock mode", () => {
    const runtime = createDummyRuntime({
      mode: "mock",
      status: "error",
      error: "FRM mock chỉ được phép chạy từ local Workbench.",
      services: undefined,
    });
    const module = useFrmPageModule(runtime);

    const root: ReactTestRenderer = create(<TestHost page={module.pages.frmTemplates} />);
    const json = JSON.stringify(root.toJSON());
    expect(json).toContain("FRM mock chỉ được phép chạy từ local Workbench.");
    expect(json).not.toContain("SharePoint");
  });

  it("renders the shared access-denied view on every FRM route when ViewTemplates is denied", () => {
    const runtime = createDummyRuntime({
      authorization: { can: () => false } as unknown as IFrmAuthorizationPort,
    });
    const module = useFrmPageModule(runtime);

    const routes = [
      module.pages.frmTemplates,
      module.pages.frmTemplateDesigner,
      module.pages.frmEmailTemplates,
      module.pages.frmTemplatePreview,
    ];

    for (const pageElement of routes) {
      const root = create(<TestHost page={pageElement} />);
      const json = JSON.stringify(root.toJSON());
      expect(json).toContain("Không có quyền truy cập");
      expect(json).toContain("quản trị biểu mẫu FRM");
      expect(json).toContain("Về trang chủ");
    }
  });
});
