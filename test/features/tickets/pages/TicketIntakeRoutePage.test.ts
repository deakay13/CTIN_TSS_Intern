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
  summary: "Cannot access application",
  requesterEmail: "requester@ctin.vn",
  severity: "Medium",
};

describe("TicketIntakeRoutePage", () => {
  it("opens the newly created ticket detail after intake succeeds", async () => {
    const renderer = create(React.createElement(TicketIntakeRoutePage, {
      dataSource: { createTicket: jest.fn().mockResolvedValue(createdTicket) },
      initialValues: {
        summary: createdTicket.summary,
        description: "The requester cannot open the application.",
        requesterEmail: createdTicket.requesterEmail,
        source: "Portal",
        customerId: 20,
        supportProjectId: 10,
        severityId: 2,
        priority: "P2",
        severity: "Medium",
      },
      supportCustomers: [{ id: 20, label: "Customer A" }],
      supportProjects: [{ id: 10, label: "Project A", customerId: 20 }],
      severityOptions: [{ id: 2, code: "Medium", label: "Medium" }],
      priorityOptions: [{ value: "P2", label: "P2" }],
    }));

    await act(async () => {
      renderer.root.findByType("form").props.onSubmit({ preventDefault: jest.fn() });
    });

    expect(navigate).toHaveBeenCalledWith("/tickets/8");
  });
});
