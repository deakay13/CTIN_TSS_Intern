import * as React from "react";
import { initializeIcons } from "@fluentui/react";
import { create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";
import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";

import { renderHook } from "../../../../helpers/renderHook";

initializeIcons(undefined, { disableWarnings: true });

jest.mock("@config/EnvConfig", () => ({
  ENV_TSS_DATA_SOURCE: "sharepoint",
  ENV_TSS_TARGET_SITE_URL: "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat",
}));

const mockUseMdmAccess = jest.fn();

jest.mock("@features/supportCatalog", () => ({
  AssetsPage: () => <div>Trang Thiết bị</div>,
  MdmPageShell: ({ children }: { children: React.ReactNode }) => (
    <section data-mdm-shell="true">{children}</section>
  ),
  SupportCategoriesPage: () => <div>Trang Khách hàng</div>,
  SupportProjectsPage: () => <div>Trang Dự án</div>,
  TicketChannelsPage: () => <div>Trang Kênh tiếp nhận</div>,
  SharePointSupportCatalogManagement: jest.fn(),
  useMdmAccess: () => mockUseMdmAccess(),
  MDM_PERMISSION_ACTION_CODES: {
    MDM_CUSTOMER_VIEW: "mdm.customer.view",
    MDM_PROJECT_VIEW: "mdm.project.view",
    MDM_DEVICE_VIEW: "mdm.device.view",
    MDM_TICKET_CHANNEL_VIEW: "mdm.ticket_channel.view",
  },
}));

import {
  MdmRouteGate,
  useMdmPageModule,
} from "../../../../../src/webparts/tss/composition/modules/mdmModule";
import { MdmPageShell } from "@features/supportCatalog";

const renderGate = (action = "mdm.project.view") => create(
  <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <MdmRouteGate
      action={action as never}
      resourceCode="MDM_TEST"
      message="Bạn không có quyền xem dữ liệu MDM."
    >
      <div>Nội dung MDM được bảo vệ</div>
    </MdmRouteGate>
  </MemoryRouter>,
);

describe("MdmRouteGate", () => {
  beforeEach(() => {
    mockUseMdmAccess.mockReset();
  });

  it("keeps protected MDM content unmounted while permission resolution is loading", () => {
    mockUseMdmAccess.mockReturnValue({
      isLoading: true,
      access: { can: () => false },
      reload: jest.fn(),
    });

    const output = JSON.stringify(renderGate().toJSON());

    expect(output).toContain("Đang kiểm tra quyền truy cập MDM");
    expect(output).not.toContain("Nội dung MDM được bảo vệ");
    expect(output).not.toContain("Về trang chủ");
  });

  it("reports an MDM resolver failure as an error with retry instead of access denied", () => {
    const reload = jest.fn();
    mockUseMdmAccess.mockReturnValue({
      isLoading: false,
      error: "Không thể tải quyền MDM.",
      access: { can: () => false },
      reload,
    });

    const root = renderGate();
    const output = JSON.stringify(root.toJSON());

    expect(output).toContain("Không thể tải quyền MDM.");
    expect(output).not.toContain("Nội dung MDM được bảo vệ");
    expect(output).not.toContain("Về trang chủ");
    root.root.findByProps({ type: "button" }).props.onClick();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("uses the shared access-denied view when the route action is denied", () => {
    mockUseMdmAccess.mockReturnValue({
      isLoading: false,
      access: { can: () => false },
      reload: jest.fn(),
    });

    const output = JSON.stringify(renderGate().toJSON());

    expect(output).toContain("Không có quyền truy cập");
    expect(output).toContain("Về trang chủ");
    expect(output).not.toContain("Nội dung MDM được bảo vệ");
  });

  it("renders protected MDM content when the exact route action is granted", () => {
    mockUseMdmAccess.mockReturnValue({
      isLoading: false,
      access: { can: (action: string) => action === "mdm.project.view" },
      reload: jest.fn(),
    });

    const output = JSON.stringify(renderGate("mdm.project.view").toJSON());

    expect(output).toContain("Nội dung MDM được bảo vệ");
    expect(output).not.toContain("Về trang chủ");
  });
});

describe("useMdmPageModule route authorization mapping", () => {
  it("uses the configured TSS site for project data import", async () => {
    const runtime = {
      adm: { access: {} },
      mdm: { supportCatalog: {} },
      platform: { operationsRuntime: { rmaCases: [], rmaEventsByCaseId: {}, transitionRma: jest.fn() } },
    } as never;
    const get = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ value: [] }) });
    const context = {
      spHttpClient: { get },
      pageContext: { web: { absoluteUrl: "https://ctinhn.sharepoint.com" } },
    } as never;
    const hook = await renderHook(
      (props: { runtime: never; context: never }) => useMdmPageModule(props.runtime, props.context),
      { runtime, context },
    );

    const routeGate = hook.getResult().pages.projectDataImport as React.ReactElement;
    const pageShell = routeGate.props.children as React.ReactElement;
    const importPage = pageShell.props.children as React.ReactElement;

    await importPage.props.dependencies.deviceAuditService.audit([]);
    expect(get.mock.calls[0][0]).toContain(ENV_TSS_TARGET_SITE_URL);
    hook.unmount();
  });

  it("provides the customer import renderer when SharePoint context is available", async () => {
    const runtime = {
      adm: { access: {} },
      mdm: { supportCatalog: {} },
      platform: { operationsRuntime: { rmaCases: [], rmaEventsByCaseId: {}, transitionRma: jest.fn() } },
    } as never;
    const context = {
      spHttpClient: { get: jest.fn(), post: jest.fn() },
      pageContext: { web: { absoluteUrl: "https://ctinhn.sharepoint.com" } },
    } as never;
    const hook = await renderHook(
      (props: { runtime: never; context: never }) => useMdmPageModule(props.runtime, props.context),
      { runtime, context },
    );

    const routeGate = hook.getResult().pages.supportCategories as React.ReactElement;
    const pageShell = routeGate.props.children as React.ReactElement;
    const categoryPage = pageShell.props.children as React.ReactElement;
    expect(categoryPage.props.renderCustomerImport).toEqual(expect.any(Function));

    hook.unmount();
  });

  it("maps every MDM page to its existing page-entry action code", async () => {
    const runtime = {
      adm: { access: {} },
      mdm: {
        supportCatalog: {},
      },
      platform: {
        operationsRuntime: {
          rmaCases: [],
          rmaEventsByCaseId: {},
          transitionRma: jest.fn(),
        },
      },
    } as never;
    const hook = await renderHook(
      (props: { runtime: never }) => useMdmPageModule(props.runtime),
      { runtime },
    );
    const pages = hook.getResult().pages;

    expect((pages.supportProjects as React.ReactElement).type).toBe(MdmRouteGate);
    expect((pages.supportProjects as React.ReactElement).props.action).toBe("mdm.project.view");
    expect((pages.assets as React.ReactElement).props.action).toBe("mdm.device.view");
    expect((pages.supportCategories as React.ReactElement).props.action).toBe("mdm.customer.view");
    expect((pages.ticketChannels as React.ReactElement).props.action).toBe("mdm.ticket_channel.view");
    expect(
      Object.prototype.hasOwnProperty.call(pages, "importReconciliation"),
    ).toBe(false);

    const gates = [
      pages.supportCategories,
      pages.supportProjects,
      pages.assets,
      pages.ticketChannels,
    ] as React.ReactElement[];
    gates.forEach((gate) => {
      expect((gate.props.children as React.ReactElement).type).toBe(MdmPageShell);
    });

    hook.unmount();
  });
});
