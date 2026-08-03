import * as React from "react";
import { act, create } from "react-test-renderer";

jest.mock("@core/ui/buttons", () => {
  const ReactRenderer = require("react");
  return { ActionButton: (props: any) => ReactRenderer.createElement("button", props, props.label) };
});
jest.mock("@core/ui/fields", () => {
  const ReactRenderer = require("react");
  return {
    ConfirmDialog: (props: any) => ReactRenderer.createElement("confirm-dialog", props),
    DropdownField: (props: any) => ReactRenderer.createElement("dropdown-field", { ...props, "aria-label": props.label }),
  };
});
jest.mock("@core/ui/InlineAlert", () => ({ InlineAlert: () => null }));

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
  it("submits selected triage values through the injected command", async () => {
    const onTriage = jest.fn().mockResolvedValue(undefined);
    const renderer = create(React.createElement(TicketWorkflowActions, {
      ticket,
      availableStatuses: [],
      triageOptions: [
        { key: "101:3", label: "DV-01 · High", supportProjectId: 101, severityId: 3, severity: "High" },
        { key: "102:2", label: "DV-02 · Major", supportProjectId: 102, severityId: 2, severity: "Major" },
      ],
      categoryOptions: [{ id: 501, label: "Network" }, { id: 502, label: "Hardware" }],
      assetOptions: [{ id: 1001, label: "ASSET-N-001", supportProjectId: 101 }, { id: 1002, label: "ASSET-C-001", supportProjectId: 102 }],
      onTriage,
    }));

    const root = renderer.root;
    await act(async () => { root.findByProps({ "aria-label": "Dự án và mức độ xử lý" }).props.onChange("102:2"); });
    await act(async () => { root.findByProps({ "aria-label": "Danh mục hỗ trợ" }).props.onChange("502"); });
    await act(async () => { root.findByProps({ "aria-label": "Tài sản liên quan" }).props.onChange("1002"); });
    await act(async () => { root.findByProps({ label: "Phân loại" }).props.onClick(); });

    expect(onTriage).toHaveBeenCalledWith({ severityId: 2, severity: "Major", supportProjectId: 102, categoryId: 502, assetId: 1002 });
  });

  it("does not render a dead triage dropdown when no eligible SLA policy was injected", () => {
    const renderer = create(React.createElement(TicketWorkflowActions, { ticket, availableStatuses: [], onTriage: jest.fn() }));
    expect(renderer.root.findAllByProps({ "aria-label": "Dự án và mức độ xử lý" })).toHaveLength(0);
  });
});
