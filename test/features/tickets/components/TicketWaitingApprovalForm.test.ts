import * as React from "react";
import { act, create } from "react-test-renderer";

jest.mock("@core/ui/buttons", () => {
  const ReactRenderer = require("react");
  return { ActionButton: (props: any) => ReactRenderer.createElement("button", props, props.label) };
});

jest.mock("@core/ui/fields", () => {
  const ReactRenderer = require("react");
  return { ConfirmDialog: (props: any) => props.open ? ReactRenderer.createElement("confirm-dialog", props) : null };
});

import { TicketWaitingApprovalForm } from "@features/tickets/components/TicketActionPanel/TicketWaitingApprovalForm";

it("approves a pending pause without opening a confirmation dialog", async () => {
  const onApprove = jest.fn().mockResolvedValue(undefined);
  const renderer = create(React.createElement(TicketWaitingApprovalForm, {
    ticket: {
      id: 2,
      ticketNumber: "TSS-202610-0002",
      source: "Portal",
      status: "InProgress",
      summary: "Ticket đang xử lý",
      requesterEmail: "user@ctin.vn",
      version: '"3"',
      slaSnapshot: {
        state: "OnTrack",
        pauseRequest: {
          status: "PendingApproval",
          waitingReason: "Customer",
          reason: "Chờ khách hàng phản hồi",
          requestedBy: "agent@ctin.vn",
          requestedAt: new Date("2026-10-06T09:00:00Z"),
        },
      },
    },
    onApprove,
    onBack: jest.fn(),
    onError: jest.fn(),
    onSuccess: jest.fn(),
  }));

  await act(async () => {
    await renderer.root.findAllByType("button")
      .find((button) => button.props.label === "Đồng ý")?.props.onClick();
  });

  expect(onApprove).toHaveBeenCalledWith(2, undefined, '"3"');
  expect(JSON.stringify(renderer.toJSON())).toContain("Lý do tạm dừng");
  expect(JSON.stringify(renderer.toJSON())).toContain("Chờ khách hàng");
  expect(JSON.stringify(renderer.toJSON())).toContain("Ghi chú yêu cầu");
  expect(JSON.stringify(renderer.toJSON())).toContain("Chờ khách hàng phản hồi");
  expect(JSON.stringify(renderer.toJSON())).toContain("agent@ctin.vn");
  expect(renderer.root.findAllByType("confirm-dialog")).toHaveLength(0);
});

it("shows inline red reject and blue agree actions", async () => {
  const onReject = jest.fn().mockResolvedValue(undefined);
  const renderer = create(React.createElement(TicketWaitingApprovalForm, {
    ticket: {
      id: 2,
      ticketNumber: "TSS-202610-0002",
      source: "Portal",
      status: "InProgress",
      summary: "Ticket đang xử lý",
      requesterEmail: "user@ctin.vn",
      version: '"3"',
    },
    onApprove: jest.fn(),
    onReject,
    onBack: jest.fn(),
    onError: jest.fn(),
    onSuccess: jest.fn(),
  }));
  const reject = renderer.root.findAllByType("button").find((button) => button.props.label === "Từ chối");
  const approve = renderer.root.findAllByType("button").find((button) => button.props.label === "Đồng ý");
  expect(reject?.props.className).toBeTruthy();
  expect(approve?.props.variant).toBe("full");

  await act(async () => {
    renderer.root.findByType("input").props.onChange({ target: { value: "Chưa đủ thông tin" } });
  });
  await act(async () => {
    await renderer.root.findAllByType("button").find((button) => button.props.label === "Từ chối")?.props.onClick();
  });
  expect(onReject).toHaveBeenCalledWith(2, "Chưa đủ thông tin", '"3"');
  expect(renderer.root.findAllByType("confirm-dialog")).toHaveLength(0);
});
