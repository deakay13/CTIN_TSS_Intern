/** @jest-environment jsdom */
import * as React from "react";
import { act, create } from "react-test-renderer";

import { TicketRmaExtension } from "@features/rma/components/TicketRmaExtension";

jest.mock("@core/ui/buttons", () => {
  const ReactRuntime = require("react");
  return {
    ActionButton: (props: any) => ReactRuntime.createElement("button", {
      ...props,
      "data-control": "ActionButton",
    }, props.label),
  };
});

jest.mock("@features/rma/components/RmaCreatePanel", () => ({
  RmaCreatePanel: () => null,
}));

const renderAfterEligibility = async (result: { eligible: boolean; disabledReason?: string }) => {
  const runtime: any = {
    actor: { email: "tester02@ctin.vn", displayName: "Tester 02" },
    accessService: { resolve: jest.fn().mockResolvedValue({
      can: (action: string) => action === "rma.create" || action === "rma.correct",
    }) },
    caseService: { prepareCreate: jest.fn().mockResolvedValue(result) },
    workflowService: {},
  };
  let renderer: any;
  await act(async () => {
    renderer = create(<TicketRmaExtension ticketId={25} runtime={runtime} />);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return renderer;
};

describe("TicketRmaExtension", () => {
  test("does not render a Create RMA button for a terminal Ticket", async () => {
    const renderer = await renderAfterEligibility({ eligible: false, disabledReason: "RMA_TICKET_TERMINAL" });

    expect(renderer.root.findAllByProps({ "data-control": "ActionButton" })).toHaveLength(0);
    expect(renderer.root.findByProps({ role: "status" }).children.join(""))
      .toBe("RMA không khả dụng: Ticket đã kết thúc");
  });

  test("keeps a disabled button with the business reason for a non-terminal ineligible Ticket", async () => {
    const renderer = await renderAfterEligibility({ eligible: false, disabledReason: "RMA_ACTIVE_CASE_EXISTS" });

    expect(renderer.root.findByProps({ "data-control": "ActionButton" }).props.disabled).toBe(true);
    expect(renderer.root.findByProps({ "data-control": "ActionButton" }).props.title)
      .toBe("Thiết bị đã có RMA đang hoạt động");
  });

  test("keeps a disabled button with the TicketType reason for Software and Service Request", async () => {
    const renderer = await renderAfterEligibility({ eligible: false, disabledReason: "RMA_TICKET_TYPE_NOT_SUPPORTED" });

    expect(renderer.root.findByProps({ "data-control": "ActionButton" }).props.disabled).toBe(true);
    expect(renderer.root.findByProps({ "data-control": "ActionButton" }).props.title)
      .toBe("RMA không áp dụng cho Ticket Phần mềm/Dịch vụ.");
  });
});
