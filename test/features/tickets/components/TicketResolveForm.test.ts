import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

jest.mock("@core/ui/buttons", () => {
  const ReactRenderer = require("react");
  return { ActionButton: (props: any) => ReactRenderer.createElement("button", props, props.label) };
});

import { TicketResolveForm } from "@features/tickets/components/TicketActionPanel/TicketResolveForm";
import type { ITicket } from "@features/tickets/models/ITicket";

const ticket: ITicket = {
  id: 783,
  ticketNumber: "TSS-REP-QA-TKT-19",
  source: "Portal",
  status: "InProgress",
  region: "North",
  summary: "QA Ticket 19",
  requesterEmail: "qa.user19@ctin.vn",
  version: '"5"',
};

describe("TicketResolveForm", () => {
  it("passes the current SharePoint ETag when resolving", async () => {
    const onResolve = jest.fn().mockResolvedValue(undefined);
    const closureFormGateway = {
      resolveForAction: jest.fn().mockResolvedValue({
        templateCode: "RESOLVE-DEFAULT",
        version: 1,
        name: "Biểu mẫu hoàn tất",
        action: "Resolve" as const,
        fields: [],
      }),
      validateAndStore: jest.fn().mockResolvedValue({
        response: {
          responseId: 91,
          ticketId: ticket.id,
          templateCode: "RESOLVE-DEFAULT",
          version: 1,
          templateCodeVersion: "RESOLVE-DEFAULT::1",
          responseSummary: "",
        },
        findings: [],
      }),
      validate: jest.fn().mockResolvedValue({ valid: true }),
    };
    let renderer: ReactTestRenderer;
    await act(async () => {
      renderer = create(React.createElement(TicketResolveForm, {
        ticket,
        onBack: jest.fn(),
        onResolve,
        closureFormGateway,
        onSuccess: jest.fn(),
        onError: jest.fn(),
      }));
    });

    const inputs = renderer.root.findAllByType("textarea");
    await act(async () => {
      inputs[0].props.onChange({ target: { value: "Lỗi cấu hình" } });
    });
    await act(async () => {
      inputs[1].props.onChange({ target: { value: "Khởi động lại" } });
    });
    await act(async () => {
      inputs[2].props.onChange({ target: { value: "Đã khắc phục" } });
    });

    const submit = renderer.root.findAllByType("button").find((button) => button.props.iconName === "CheckMark");
    await act(async () => {
      await submit?.props.onClick();
    });

    expect(closureFormGateway.validateAndStore).toHaveBeenCalledWith({
      ticketId: 783,
      action: "Resolve",
      customerKey: undefined,
      projectKey: undefined,
      ticketTypeKey: undefined,
      severityCode: undefined,
      statusKey: "InProgress",
      templateCode: "RESOLVE-DEFAULT",
      version: 1,
      answers: {},
    });
    expect(onResolve).toHaveBeenCalledWith(783, {
      rootCause: "Lỗi cấu hình",
      workaround: "Khởi động lại",
      resolution: "Đã khắc phục",
    }, '"5"', 91);
  });
});
