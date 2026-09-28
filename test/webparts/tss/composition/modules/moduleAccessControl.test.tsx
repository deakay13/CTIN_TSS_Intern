import * as React from "react";
import { create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";

import type { IFrmAuthorizationPort } from "@features/dynamicForms/contracts/IFrmAuthorizationPort";
import type { TssRuntime } from "@features/supportRuntime/useTssRuntime";
import {
  TICKET_PERMISSION_ACTION_CODES,
  type ITicketRuntimeAccess,
} from "@features/tickets/contracts/TicketAuthorization";
import { useFrmPageModule } from "../../../../../src/webparts/tss/composition/modules/frmModule";
import { TicketAccessGate } from "../../../../../src/webparts/tss/composition/modules/tktModule";

const TestHost: React.FC<{ page: React.ReactNode }> = ({ page }) => (
  <MemoryRouter>{page}</MemoryRouter>
);

const createFrmRuntime = (overrides: Partial<TssRuntime["frm"]>): TssRuntime => ({
  frm: {
    mode: "sharepoint",
    status: "ready",
    services: {
      emailService: {} as never,
      fieldService: {} as never,
      lifecycleService: {} as never,
      previewService: {} as never,
      responseService: {} as never,
      runtimeEmailService: {} as never,
      runtimeService: {} as never,
    },
    retry: () => undefined,
    ...overrides,
  },
} as TssRuntime);

describe("TKT and FRM page access control", () => {
  it("hides protected TKT content behind the shared access-denied view", () => {
    const access = { canAction: () => false } as unknown as ITicketRuntimeAccess;
    const root = create(
      <TestHost page={(
        <TicketAccessGate access={access} action={TICKET_PERMISSION_ACTION_CODES.read}>
          <div>Nội dung được bảo vệ</div>
        </TicketAccessGate>
      )} />,
    );
    const output = JSON.stringify(root.toJSON());

    expect(output).toContain("Không có quyền truy cập");
    expect(output).toContain("Bạn không có quyền truy cập vào Phiếu hỗ trợ kỹ thuật của hệ thống TSS.");
    expect(output).not.toContain("Nội dung được bảo vệ");
  });

  it("distinguishes a TKT authorization loading failure from an access denial", () => {
    const root = create(
      <TestHost page={(
        <TicketAccessGate error="Không thể tải quyền TKT." action={TICKET_PERMISSION_ACTION_CODES.read}>
          <div>Nội dung được bảo vệ</div>
        </TicketAccessGate>
      )} />,
    );
    const output = JSON.stringify(root.toJSON());

    expect(output).toContain("Không thể tải quyền TKT.");
    expect(output).not.toContain("Về trang chủ");
  });

  it("protects every FRM management route when ViewTemplates is denied", () => {
    const runtime = createFrmRuntime({
      authorization: { can: () => false } as unknown as IFrmAuthorizationPort,
    });
    const pages = useFrmPageModule(runtime).pages;

    Object.entries(pages).forEach(([pageKey, page]) => {
      const root = create(<TestHost page={page} />);
      const output = JSON.stringify(root.toJSON());
      expect(output).toContain("Không có quyền truy cập");
      expect(output).toContain(
        pageKey === "frmEmailTemplates"
          ? "Bạn không có quyền truy cập vào Mẫu email của hệ thống TSS."
          : "Bạn không có quyền truy cập vào Biểu mẫu của hệ thống TSS.",
      );
    });
  });

  it("shows the FRM runtime error instead of reporting a false access denial", () => {
    const runtime = createFrmRuntime({
      status: "error",
      error: "Không thể kết nối FRM.",
      services: undefined,
    });
    const root = create(<TestHost page={useFrmPageModule(runtime).pages.frmTemplates} />);
    const output = JSON.stringify(root.toJSON());

    expect(output).toContain("Không thể kết nối FRM.");
    expect(output).not.toContain("Về trang chủ");
  });
});
