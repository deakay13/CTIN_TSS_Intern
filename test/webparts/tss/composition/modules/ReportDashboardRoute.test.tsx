import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

const mockResolveReportAccess = jest.fn();
const mockCreateReportServices = jest.fn((_context: unknown, _access: unknown) => ({
  dashboard: { load: jest.fn() },
  rebuild: { rebuild: jest.fn() },
  query: { createDefaultQuery: jest.fn() },
  filterOptions: { load: jest.fn(), resolve: jest.fn() },
  phase2: {},
  phase3: {},
}));

jest.mock("@features/reporting", () => ({
  createReportServices: (context: unknown, access: unknown) => mockCreateReportServices(context, access),
  REPORT_PERMISSION_ACTION_CODES: { view: "report.view" },
  ReportDashboardPage: () => <div>Nội dung Báo cáo được bảo vệ</div>,
}));

jest.mock("@features/onCall", () => ({ OnCallPage: () => null }));
jest.mock("@features/intakeRequest", () => ({ IntakeRoutePage: () => null }));

jest.mock(
  "../../../../../src/webparts/tss/composition/reporting/ReportRuntimeAccessResolver",
  () => ({
    ReportRuntimeAccessResolver: jest.fn().mockImplementation(() => ({
      resolve: (...args: unknown[]) => mockResolveReportAccess(...args),
    })),
  }),
);

import { ReportDashboardRoute } from "../../../../../src/webparts/tss/composition/modules/platformModule";

const context = {
  pageContext: { user: { email: "reporter@ctin.vn" } },
} as unknown as WebPartContext;
const currentUser = {
  email: "reporter@ctin.vn",
  displayName: "Người dùng Báo cáo",
  loginName: "reporter@ctin.vn",
};

const createAccess = (granted: boolean) => ({
  can: (actionCode: string) => granted && actionCode === "report.view",
  savedViews: {
    canShare: false,
    visibleSharedScopes: [] as string[],
    sharedScopeOptions: [] as string[],
  },
});

const renderRoute = async (): Promise<ReactTestRenderer> => {
  let root!: ReactTestRenderer;
  await act(async () => {
    root = create(
      <MemoryRouter>
        <ReportDashboardRoute context={context} currentUser={currentUser} />
      </MemoryRouter>,
    );
    await new Promise((resolveFlush) => setImmediate(resolveFlush));
  });
  return root;
};

describe("ReportDashboardRoute access states", () => {
  beforeEach(() => {
    mockResolveReportAccess.mockReset();
    mockCreateReportServices.mockClear();
  });

  it("reports a resolver failure as a technical error instead of access denied", async () => {
    mockResolveReportAccess.mockRejectedValue(new Error("SharePoint unavailable"));

    const output = JSON.stringify((await renderRoute()).toJSON());

    expect(output).toContain("Không thể kiểm tra quyền truy cập báo cáo.");
    expect(output).not.toContain("Về trang chủ");
    expect(output).not.toContain("Nội dung Báo cáo được bảo vệ");
    expect(mockCreateReportServices).not.toHaveBeenCalled();
  });

  it("uses the shared access-denied view after report.view is denied", async () => {
    mockResolveReportAccess.mockResolvedValue(createAccess(false));

    const output = JSON.stringify((await renderRoute()).toJSON());

    expect(output).toContain("Không có quyền truy cập");
    expect(output).toContain("Về trang chủ");
    expect(output).not.toContain("Nội dung Báo cáo được bảo vệ");
    expect(mockCreateReportServices).not.toHaveBeenCalled();
  });

  it("constructs report services and renders the dashboard after report.view is granted", async () => {
    mockResolveReportAccess.mockResolvedValue(createAccess(true));

    const output = JSON.stringify((await renderRoute()).toJSON());

    expect(output).toContain("Nội dung Báo cáo được bảo vệ");
    expect(output).not.toContain("Về trang chủ");
    expect(mockCreateReportServices).toHaveBeenCalledTimes(1);
  });
});
