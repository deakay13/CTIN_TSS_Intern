import * as React from "react";
import { create } from "react-test-renderer";
import { IntakeDetailModal } from "@features/intakeRequest/components/IntakeDetailModal/IntakeDetailModal";
import type { IIntakeRequest } from "@features/intakeRequest/models/IIntakeRequest";

jest.mock("@fluentui/react", () => {
  const ReactRuntime = require("react") as typeof React;
  return {
    Icon: (props: any) => ReactRuntime.createElement("span", null, props.children),
    Modal: (props: any) => props.isOpen ? ReactRuntime.createElement("div", null, props.children) : null,
    IconButton: (props: any) => ReactRuntime.createElement("button", { onClick: props.onClick }, props.ariaLabel),
  };
});

jest.mock("@core/ui/buttons/ActionButton", () => ({
  __esModule: true,
  default: (props: any) => <button type="button" onClick={props.onClick}>{props.label}</button>,
}));

jest.mock("@core/ui/InlineAlert/InlineAlert", () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock("@core/ui/SidePanel/SidePanel", () => ({
  __esModule: true,
  default: (props: any) => <section>{props.children}{props.footer}</section>,
}));

jest.mock("@features/intakeRequest/components/IntakeAccessContext", () => ({
  useIntakeAccess: () => ({ access: { can: () => true } }),
}));

const makeItem = (extra: Partial<IIntakeRequest> = {}): IIntakeRequest => ({
  id: 1,
  intakeCode: "INT-1",
  requestNumber: "INT-1",
  sourceType: "Email",
  source: "Email",
  status: "Confirmed",
  subject: "Không truy cập được hệ thống",
  senderName: "Nguyễn Văn A",
  senderEmail: "a@example.com",
  bodyOriginal: "Nội dung yêu cầu",
  content: "Nội dung yêu cầu",
  receivedAt: "2026-08-28T00:00:00.000Z",
  attachments: [],
  alerts: [],
  ...extra,
});

const buttonLabels = (item: IIntakeRequest): string[] => {
  const root = create(
    <IntakeDetailModal
      isOpen={true}
      onClose={jest.fn()}
      item={item}
      onCreateTicket={jest.fn()}
      onOpenReject={jest.fn()}
      onOpenEdit={jest.fn()}
      onOpenReply={jest.fn()}
    />,
  ).root;

  return root.findAllByType("button").map((button) => button.children.join(""));
};

describe("IntakeDetailModal", () => {
  it("shows direct supplement, ticket, and reject actions without an acknowledge action", () => {
    const labels = buttonLabels(makeItem());

    expect(labels).toEqual(expect.arrayContaining(["Bổ sung", "Tạo Ticket", "Từ chối"]));
    expect(labels).not.toContain("Xác nhận");
  });

  it("only shows the email reply action after a ticket exists", () => {
    const labels = buttonLabels(makeItem({ confirmedTicketId: 42 }));

    expect(labels).toEqual(expect.arrayContaining(["Gửi Phản hồi Email"]));
    expect(labels).not.toContain("Bổ sung");
    expect(labels).not.toContain("Tạo Ticket");
    expect(labels).not.toContain("Từ chối");
  });
});
