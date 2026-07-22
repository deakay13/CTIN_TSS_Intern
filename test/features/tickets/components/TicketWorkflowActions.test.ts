import * as React from "react";
import { act, create } from "react-test-renderer";

import { TicketWorkflowActions } from "@features/tickets/components/TicketWorkflowActions/TicketWorkflowActions";
import type { ITicket } from "@features/tickets";

const ticket: ITicket = {
  id: 7,
  ticketNumber: "TSS-0007",
  source: "Portal",
  status: "InProgress",
  region: "North",
  summary: "Mất kết nối dịch vụ",
  requesterEmail: "requester@ctin.vn",
};

describe("TicketWorkflowActions", () => {
  it("delegates workflow inputs to injected handlers without owning ticket mutations", async () => {
    const onAssign = jest.fn().mockResolvedValue(undefined);
    const onChangeStatus = jest.fn().mockResolvedValue(undefined);
    const onResolve = jest.fn().mockResolvedValue(undefined);
    const onClose = jest.fn().mockResolvedValue(undefined);
    const renderer = create(
      React.createElement(TicketWorkflowActions, {
        ticket,
        availableStatuses: ["PendingCustomer", "Resolved"],
        onAssign,
        onChangeStatus,
        onResolve,
        onClose,
      }),
    );

    const root = renderer.root;
    await act(async () => {
      root.findByProps({ "aria-label": "Email người xử lý" }).props.onChange({ target: { value: "l1@ctin.vn" } });
    });
    await act(async () => {
      root.findByProps({ "aria-label": "Gán người xử lý" }).props.onClick();
    });
    await act(async () => {
      root.findByProps({ "aria-label": "Trạng thái tiếp theo" }).props.onChange({ target: { value: "PendingCustomer" } });
    });
    await act(async () => {
      root.findByProps({ "aria-label": "Cập nhật trạng thái" }).props.onClick();
    });
    await act(async () => {
      root.findByProps({ "aria-label": "Tóm tắt xử lý" }).props.onChange({ target: { value: "Đã khôi phục kết nối" } });
    });
    await act(async () => {
      root.findByProps({ "aria-label": "Hoàn tất xử lý" }).props.onClick();
    });
    await act(async () => {
      root.findByProps({ "aria-label": "Bằng chứng đóng yêu cầu" }).props.onChange({ target: { value: "Người yêu cầu xác nhận" } });
    });
    await act(async () => {
      root.findByProps({ "aria-label": "Đóng yêu cầu" }).props.onClick();
    });

    expect(onAssign).toHaveBeenCalledWith("l1@ctin.vn");
    expect(onChangeStatus).toHaveBeenCalledWith("PendingCustomer");
    expect(onResolve).toHaveBeenCalledWith("Đã khôi phục kết nối");
    expect(onClose).toHaveBeenCalledWith("Người yêu cầu xác nhận");
  });

  it("does not render controls whose handlers were not injected", () => {
    const renderer = create(React.createElement(TicketWorkflowActions, { ticket, availableStatuses: [] }));

    expect(renderer.root.findAllByProps({ "aria-label": "Gán người xử lý" })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ "aria-label": "Cập nhật trạng thái" })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ "aria-label": "Hoàn tất xử lý" })).toHaveLength(0);
  });
});
