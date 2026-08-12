import * as React from "react";
import { create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";

import {
  TICKET_PERMISSION_ACTION_CODES,
  type ITicketRuntimeAccess,
} from "@features/tickets/contracts/TicketAuthorization";
import { TicketAccessGate } from "../../../../../src/webparts/tss/composition/modules/tktModule";

describe("TicketAccessGate", () => {
  it("renders the shared access-denied view and hides protected content when access is denied", () => {
    const access = {
      canAction: () => false,
    } as unknown as ITicketRuntimeAccess;

    const root = create(
      <MemoryRouter>
        <TicketAccessGate access={access} action={TICKET_PERMISSION_ACTION_CODES.read}>
          <div>Nội dung được bảo vệ</div>
        </TicketAccessGate>
      </MemoryRouter>,
    );
    const json = JSON.stringify(root.toJSON());

    expect(json).toContain("Không có quyền truy cập");
    expect(json).toContain("quản lý phiếu yêu cầu");
    expect(json).toContain("Về trang chủ");
    expect(json).not.toContain("Nội dung được bảo vệ");
  });
});
