import * as React from "react";
import { act, create } from "react-test-renderer";

jest.mock("@core/ui/buttons", () => {
  const ReactRenderer = require("react");
  return { ActionButton: (props: any) => ReactRenderer.createElement("button", props, props.label) };
});

jest.mock("@core/ui/fields", () => {
  const ReactRenderer = require("react");
  return { ConfirmDialog: (props: any) => props.open ? ReactRenderer.createElement("confirm-dialog", { ...props, "data-component": "confirm-dialog" }) : null };
});

import { TicketCloseForm } from "@features/tickets/components/TicketActionPanel/TicketCloseForm";
import type { ITicket } from "@features/tickets/models/ITicket";

const ticket: ITicket = {
  id: 22,
  ticketNumber: "TSS-REP-QA-TKT-22",
  source: "Portal",
  status: "Resolved",
  summary: "QA Ticket 22",
  requesterEmail: "qa.user22@ctin.vn",
  version: '"8"',
};

describe("TicketCloseForm", () => {
  it("passes the current SharePoint ETag when closing", async () => {
    const onCloseTicket = jest.fn().mockResolvedValue(undefined);
    const renderer = create(React.createElement(TicketCloseForm, {
      ticket,
      onBack: jest.fn(),
      onCloseTicket,
      onSuccess: jest.fn(),
      onError: jest.fn(),
    }));

    await act(async () => {
      renderer.root.findByType("input").props.onChange({ target: { value: "Đã xác nhận nghiệm thu" } });
    });
    await act(async () => {
      renderer.root.findAllByType("button").find((button) => button.props.iconName === "Lock")?.props.onClick();
    });
    await act(async () => {
      await renderer.root.findByProps({ "data-component": "confirm-dialog" }).props.onConfirm();
    });

    expect(onCloseTicket).toHaveBeenCalledWith(22, "Đã xác nhận nghiệm thu", '"8"');
    renderer.unmount();
  });
});
