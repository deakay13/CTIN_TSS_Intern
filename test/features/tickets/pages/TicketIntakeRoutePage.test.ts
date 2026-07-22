import * as React from "react";
import { act, create } from "react-test-renderer";

import type { ITicket } from "@features/tickets";
import { TicketIntakeRoutePage } from "@features/tickets/pages/intakePage/TicketIntakeRoutePage";

const navigate = jest.fn();
jest.mock("react-router-dom", () => ({ useNavigate: () => navigate }));

const createdTicket: ITicket = {
  id: 8,
  ticketNumber: "TSS-0008",
  source: "Portal",
  status: "New",
  region: "North",
  summary: "Không truy cập được ứng dụng",
  requesterEmail: "requester@ctin.vn",
  severity: "Medium",
};

describe("TicketIntakeRoutePage", () => {
  it("opens the newly created ticket detail after intake succeeds", async () => {
    const renderer = create(React.createElement(TicketIntakeRoutePage, {
      dataSource: { createTicket: jest.fn().mockResolvedValue(createdTicket) },
      initialValues: {
        summary: createdTicket.summary,
        requesterEmail: createdTicket.requesterEmail,
        source: "Portal",
        severity: "Medium",
        supportProjectId: undefined,
      },
      supportProjects: [{ id: 10, label: "DV-01 · Khách hàng A" }],
    }));

    await act(async () => {
      renderer.root.findByProps({ "aria-label": "Dự án hỗ trợ" }).props.onChange({ target: { value: "10" } });
    });
    await act(async () => {
      renderer.root.findByType("form").props.onSubmit({ preventDefault: jest.fn() });
    });

    expect(navigate).toHaveBeenCalledWith("/tickets/8");
  });
});
