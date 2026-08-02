import * as React from "react";
import { act, create } from "react-test-renderer";

jest.mock("@core/ui/fields", () => ({
  ConfirmDialog: () => null,
}));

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
  it("submits the selected project, category, severity, and optional asset for triage", async () => {
    const onTriage = jest.fn().mockResolvedValue(undefined);
    const renderer = create(
      React.createElement(TicketWorkflowActions, {
        ticket,
        availableStatuses: [],
        triageOptions: [
          { key: "101:3", label: "DV-01 · High", supportProjectId: 101, severityId: 3, severity: "High" },
          { key: "102:2", label: "DV-02 · Major", supportProjectId: 102, severityId: 2, severity: "Major" },
        ],
        categoryOptions: [
          { id: 501, label: "Network" },
          { id: 502, label: "Hardware" },
        ],
        assetOptions: [
          { id: 1001, label: "ASSET-N-001", supportProjectId: 101 },
          { id: 1002, label: "ASSET-C-001", supportProjectId: 102 },
        ],
        onTriage,
      }),
    );

    const root = renderer.root;
    await act(async () => {
      root.findByProps({ "aria-label": "Dự án và mức độ xử lý" }).props.onChange({ target: { value: "102:2" } });
    });
    await act(async () => {
      root.findByProps({ "aria-label": "Danh mục hỗ trợ" }).props.onChange({ target: { value: "502" } });
    });
    await act(async () => {
      root.findByProps({ "aria-label": "Tài sản liên quan" }).props.onChange({ target: { value: "1002" } });
    });
    await act(async () => {
      root.findByProps({ "aria-label": "Phân loại yêu cầu" }).props.onClick();
    });

    expect(onTriage).toHaveBeenCalledWith({
      severityId: 2,
      severity: "Major",
      supportProjectId: 102,
      categoryId: 502,
      assetId: 1002,
    });
  });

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

    expect(onClose).not.toHaveBeenCalled();
    await act(async () => {
      root.findByProps({ title: "Đóng Ticket TSS-0007?" }).props.onConfirm();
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
