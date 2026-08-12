import * as React from "react";
import { create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";

import { renderHook } from "../../../../helpers/renderHook";

const mockUseMdmAccess = jest.fn();

jest.mock("@features/supportCatalog", () => ({
  AssetsPage: () => <div>Trang Thiết bị</div>,
  SupportCategoriesPage: () => <div>Trang Khách hàng</div>,
  SupportProjectsPage: () => <div>Trang Dự án</div>,
  SharePointSupportCatalogManagement: jest.fn(),
  useMdmAccess: () => mockUseMdmAccess(),
  MDM_PERMISSION_ACTION_CODES: {
    MDM_CUSTOMER_VIEW: "mdm.customer.view",
    MDM_PROJECT_VIEW: "mdm.project.view",
    MDM_DEVICE_VIEW: "mdm.device.view",
    MDM_IMPORT_EXECUTE: "mdm.import.execute",
  },
}));

jest.mock("@features/supportImport", () => ({
  SupportImportPage: () => <div>Trang Nhập dữ liệu</div>,
}));

import {
  MdmRouteGate,
  useMdmPageModule,
} from "../../../../../src/webparts/tss/composition/modules/mdmModule";

const renderGate = (action = "mdm.project.view") => create(
  <MemoryRouter>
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
  it("maps every MDM page to its existing page-entry action code", async () => {
    const runtime = {
      adm: { access: {} },
      mdm: {
        supportCatalog: {},
        importSchemas: [],
        importSources: [],
        supportImportDataSource: {},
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
    expect((pages.importReconciliation as React.ReactElement).props.action).toBe("mdm.import.execute");

    hook.unmount();
  });
});
