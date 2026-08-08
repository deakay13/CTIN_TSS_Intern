import * as React from "react";
import { act, create } from "react-test-renderer";

import type { ITicket } from "@features/tickets";
import { TicketCreateRoutePage } from "@features/tickets/pages/createPage/TicketCreateRoutePage";
import { TicketCreatePage } from "@features/tickets/pages/createPage/TicketCreatePage";
import { TicketRequestFields } from "@features/tickets/components/TicketForm/TicketRequestFields";
const TicketIntakeRoutePage = TicketCreateRoutePage;

jest.mock("@core/ui/Toast", () => ({
  useToast: () => ({ success: jest.fn(), error: jest.fn() }),
}));

jest.mock("@core/ui/buttons", () => {
  const ReactRenderer = require("react");
  return { ActionButton: (props: any) => ReactRenderer.createElement("button", props, props.label) };
});
jest.mock("@core/ui/fields", () => ({ DropdownField: () => null }));
jest.mock("@core/ui/InlineAlert", () => {
  const ReactRenderer = require("react");
  return {
    InlineAlert: ({ message }: { message?: string }) => message
      ? ReactRenderer.createElement("div", { role: "alert" }, ReactRenderer.createElement("span", null, message))
      : null,
  };
});

const navigate = jest.fn();
let locationState: Record<string, unknown> | undefined;
jest.mock("react-router-dom", () => ({
  useNavigate: () => navigate,
  useLocation: () => ({ state: locationState }),
}));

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
  beforeEach(() => {
    navigate.mockReset();
    locationState = undefined;
  });

  it("prefills request fields before the form mounts when Intake has no attachments", () => {
    locationState = {
      intakeRequest: {
        id: 89255,
        intakeCode: "INT-2026-89255",
        requestNumber: "INT-2026-89255",
        sourceType: "Hotline",
        source: "Hotline",
        senderName: "Nguyễn Văn b",
        senderEmail: "nguyenvanB@ctin.com",
        subject: "Test tạo Intake 123",
        bodyOriginal: "Test tạo intake 123",
        content: "Test tạo intake 123",
        receivedAt: "2026-08-08T11:48:09+07:00",
        status: "Processing",
        attachments: [],
      },
    };

    const renderer = create(React.createElement(TicketIntakeRoutePage, {
      dataSource: { createTicket: jest.fn() },
      initialValues: {
        summary: "",
        description: "",
        requesterName: "Tester 02",
        requesterEmail: "tester02@ctin.vn",
        source: "Portal",
        serial: "",
      },
    }));

    expect(renderer.root.findByType(TicketRequestFields).props.values).toEqual({
      summary: "Test tạo Intake 123",
      description: "Test tạo intake 123",
      requesterName: "Nguyễn Văn b",
      requesterEmail: "nguyenvanB@ctin.com",
      source: "Hotline",
    });
  });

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
        ticketType: "Incident",
        severity: "Medium",
        serial: "",
      },
      supportCustomers: [{ id: 20, label: "Customer A" }],
      supportProjects: [{ id: 10, label: "Project A", customerId: 20 }],
      severityOptions: [{ id: 2, code: "Medium", label: "Medium" }],
      priorityOptions: [{ value: "P2", label: "P2" }],
    }));

    await act(async () => {
      await renderer.root.findByType(TicketCreatePage).props.onCreated(createdTicket);
    });

    expect(navigate).toHaveBeenCalledWith("/tickets/8");
  });
});
