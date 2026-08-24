/**
 * @jest-environment jsdom
 */
import * as React from "react";
import { act, create } from "react-test-renderer";

import type { IIntakeEmailReplyRuntime } from
  "@features/intakeRequest/contracts/IIntakeEmailReply";
import type { ITicket } from "@features/tickets/models/ITicket";
import { TicketIntakeEmailReplyExtension } from
  "../../../../../src/webparts/tss/composition/intake/TicketIntakeEmailReplyExtension";

const navigate = jest.fn();
const setSearchParams = jest.fn();
let searchParams = new URLSearchParams();

jest.mock("react-router-dom", () => ({
  useNavigate: () => navigate,
  useSearchParams: () => [searchParams, setSearchParams],
}));
jest.mock("@features/intakeRequest", () => ({
  IntakeEmailReplyModal: (props: any) => React.createElement("div", {
    ...props,
    "data-testid": "modal-probe",
  }),
}));

const ticket: ITicket = {
  id: 84,
  ticketNumber: "TKT-0084",
  source: "Email",
  status: "New",
  summary: "Không thể đăng nhập",
  description: "Ứng dụng báo sai mật khẩu",
  requesterEmail: "khachhang@example.com",
  requesterName: "Nguyễn Văn A",
  severityCode: "SVRT-03",
  ticketType: "Incident",
  assigneeName: "Kỹ sư được phân công",
  assigneeEmail: "agent@ctin.vn",
  rootCause: "Sai cấu hình",
  workaround: "Đặt lại mật khẩu",
  resolution: "Đã cập nhật cấu hình",
  customerSnapshot: { id: 1, code: "CUST-01", name: "Khách hàng A" },
  projectSnapshot: { id: 2, code: "PROJ-01", name: "Dự án A" },
};

const runtime: IIntakeEmailReplyRuntime = {
  status: "loading",
  retry: jest.fn(),
};

describe("TicketIntakeEmailReplyExtension", () => {
  beforeEach(() => {
    navigate.mockReset();
    setSearchParams.mockReset();
    setSearchParams.mockImplementation((next: URLSearchParams) => {
      searchParams = next;
    });
    searchParams = new URLSearchParams("autoReplyFromIntake=42&tab=timeline");
  });

  it("opens from the deep link, maps Ticket context, and consumes only its parameter", async () => {
    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(
        <TicketIntakeEmailReplyExtension
          ticket={ticket}
          runtime={runtime}
        />,
      );
    });

    const modal = renderer!.root.findByProps({ "data-testid": "modal-probe" });
    expect(modal.props.isOpen).toBe(true);
    expect(modal.props.runtime).toBe(runtime);
    expect(modal.props.context).toEqual({
      intakeId: 42,
      ticketId: 84,
      referenceCode: "TKT-0084",
      recipientEmail: "khachhang@example.com",
      recipientName: "Nguyễn Văn A",
      customerKey: "CUST-01",
      projectKey: "PROJ-01",
      ticketTypeKey: "Incident",
      severityCode: "SVRT-03",
      statusKey: "New",
      summary: "Không thể đăng nhập",
      issueDescription: "Ứng dụng báo sai mật khẩu",
      assigneeName: "Kỹ sư được phân công",
      assigneeEmail: "agent@ctin.vn",
      rootCause: "Sai cấu hình",
      workaround: "Đặt lại mật khẩu",
      resolution: "Đã cập nhật cấu hình",
    });
    expect(setSearchParams).toHaveBeenCalledWith(
      expect.any(URLSearchParams),
      { replace: true },
    );
    const consumed = setSearchParams.mock.calls[0][0] as URLSearchParams;
    expect(consumed.has("autoReplyFromIntake")).toBe(false);
    expect(consumed.get("tab")).toBe("timeline");
  });

  it("navigates back to Intake only after a successful send callback", async () => {
    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(
        <TicketIntakeEmailReplyExtension
          ticket={ticket}
          runtime={runtime}
        />,
      );
    });

    await act(async () => {
      renderer!.root.findByProps({ "data-testid": "modal-probe" }).props.onSent();
    });

    expect(navigate).toHaveBeenCalledWith("/intake");
  });

  it("opens without an Intake ID for the legacy true query value", async () => {
    searchParams = new URLSearchParams("autoReplyFromIntake=true");
    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(
        <TicketIntakeEmailReplyExtension
          ticket={ticket}
          runtime={runtime}
        />,
      );
    });

    const modal = renderer!.root.findByProps({ "data-testid": "modal-probe" });
    expect(modal.props.isOpen).toBe(true);
    expect(modal.props.context.intakeId).toBeUndefined();
  });

  it("waits for assignment before opening and consuming the intake email marker", async () => {
    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(
        <TicketIntakeEmailReplyExtension
          ticket={{ ...ticket, assigneeName: undefined, assigneeEmail: undefined }}
          runtime={runtime}
        />,
      );
    });

    const modal = renderer!.root.findByProps({ "data-testid": "modal-probe" });
    expect(modal.props.isOpen).toBe(false);
    expect(setSearchParams).not.toHaveBeenCalled();

    await act(async () => {
      renderer!.update(
        <TicketIntakeEmailReplyExtension ticket={ticket} runtime={runtime} />,
      );
    });

    expect(modal.props.isOpen).toBe(true);
    expect(modal.props.context).toEqual(expect.objectContaining({
      assigneeName: "Kỹ sư được phân công",
      assigneeEmail: "agent@ctin.vn",
    }));
    expect(setSearchParams).toHaveBeenCalledWith(
      expect.any(URLSearchParams),
      { replace: true },
    );
  });
});
