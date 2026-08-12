import * as React from "react";
import { create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";

const mockAdmAccess = jest.fn();

jest.mock("@features/supportAccess/ui", () => ({
  useAdmAccess: () => mockAdmAccess(),
}));

import { AdmRouteGuard } from "../../../../src/webparts/tss/routing/AdmRouteGuard";

const renderGuard = (): ReturnType<typeof create> => create(
  <MemoryRouter>
    <AdmRouteGuard>
      <div>Nội dung ADM được bảo vệ</div>
    </AdmRouteGuard>
  </MemoryRouter>,
);

describe("AdmRouteGuard", () => {
  beforeEach(() => {
    mockAdmAccess.mockReset();
  });

  it("keeps protected ADM content unmounted while permission resolution is loading", () => {
    mockAdmAccess.mockReturnValue({
      isLoading: true,
      access: { hasAnyAccess: false },
      reload: jest.fn(),
    });

    const output = JSON.stringify(renderGuard().toJSON());

    expect(output).toContain("Đang kiểm tra quyền truy cập ADM");
    expect(output).not.toContain("Nội dung ADM được bảo vệ");
    expect(output).not.toContain("Về trang chủ");
  });

  it("reports an ADM resolver failure as an error with retry instead of access denied", () => {
    const reload = jest.fn();
    mockAdmAccess.mockReturnValue({
      isLoading: false,
      error: "Không thể tải quyền ADM.",
      access: { hasAnyAccess: false },
      reload,
    });

    const root = renderGuard();
    const output = JSON.stringify(root.toJSON());

    expect(output).toContain("Không thể tải quyền ADM.");
    expect(output).not.toContain("Nội dung ADM được bảo vệ");
    expect(output).not.toContain("Về trang chủ");
    root.root.findByProps({ type: "button" }).props.onClick();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("uses the shared access-denied view after a confirmed ADM denial", () => {
    mockAdmAccess.mockReturnValue({
      isLoading: false,
      access: { hasAnyAccess: false },
      reload: jest.fn(),
    });

    const output = JSON.stringify(renderGuard().toJSON());

    expect(output).toContain("Không có quyền truy cập");
    expect(output).toContain("Quản trị hệ thống");
    expect(output).toContain("Về trang chủ");
    expect(output).not.toContain("Nội dung ADM được bảo vệ");
  });

  it("renders protected ADM content after access is granted", () => {
    mockAdmAccess.mockReturnValue({
      isLoading: false,
      access: { hasAnyAccess: true },
      reload: jest.fn(),
    });

    const output = JSON.stringify(renderGuard().toJSON());

    expect(output).toContain("Nội dung ADM được bảo vệ");
    expect(output).not.toContain("Về trang chủ");
  });
});
