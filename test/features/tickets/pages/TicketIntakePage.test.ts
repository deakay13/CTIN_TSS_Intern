import * as React from "react";
import { act, create } from "react-test-renderer";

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

import type { ITicket } from "@features/tickets";
import { TicketCreatePage } from "@features/tickets/pages/createPage/TicketCreatePage";
const TicketIntakePage = TicketCreatePage;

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

const catalogProps = {
  supportCustomers: [{ id: 20, label: "Customer A" }],
  supportProjects: [
    { id: 10, label: "Project A", customerId: 20 },
    { id: 11, label: "Project B", customerId: 20 },
  ],
  supportDevices: [{ id: 4, label: "Device 04", serial: "SN-0004", supportProjectId: 11 }],
  severityOptions: [{ id: 2, code: "Medium", label: "Medium" }],
  priorityOptions: [{ value: "P2", label: "P2" }],
};

describe("TicketIntakePage", () => {
  it("submits the complete intake values through the injected datasource", async () => {
    const createTicket = jest.fn().mockResolvedValue(createdTicket);
    const onCreated = jest.fn();
    const renderer = create(
      React.createElement(TicketIntakePage, {
        dataSource: { createTicket },
        initialValues: {
          summary: "Cannot access application",
          description: "The requester cannot open the application.",
          requesterEmail: "requester@ctin.vn",
          source: "Portal",
          customerId: 20,
          supportProjectId: 11,
          deviceId: 4,
          serial: "SN-0004",
          severityId: 2,
          priority: "P2",
          ticketType: "Incident",
          severity: "Medium",
        },
        ...catalogProps,
        onCreated,
      }),
    );

    await act(async () => {
      renderer.root.findByType("form").props.onSubmit({ preventDefault: jest.fn() });
    });
    await act(async () => {
      renderer.root.findByProps({ iconName: "Accept" }).props.onClick();
    });

    expect(createTicket).toHaveBeenCalledWith({
      attachments: [],
      summary: "Cannot access application",
      description: "The requester cannot open the application.",
      requesterName: "",
      requesterEmail: "requester@ctin.vn",
      source: "Portal",
      customerId: 20,
      projectId: 11,
      supportProjectId: 11,
      deviceId: 4,
      serial: "SN-0004",
      severityId: 2,
      severity: "Medium",
      priority: "P2",
      ticketType: "Incident",
    });
    expect(onCreated).toHaveBeenCalledWith(createdTicket);
  });

  it("renders a datasource error without navigating away from the form", async () => {
    const renderer = create(
      React.createElement(TicketIntakePage, {
        dataSource: { createTicket: jest.fn().mockRejectedValue(new Error("Unable to create ticket")) },
        initialValues: {
          summary: "Authentication failure",
          description: "The requester receives an authentication failure.",
          requesterEmail: "requester@ctin.vn",
          source: "Portal",
          customerId: 20,
          supportProjectId: 10,
          severityId: 2,
          priority: "P2",
          ticketType: "Incident",
          severity: "High",
          serial: "",
        },
        ...catalogProps,
        onCreated: jest.fn(),
      }),
    );

    await act(async () => {
      renderer.root.findByType("form").props.onSubmit({ preventDefault: jest.fn() });
    });
    await act(async () => {
      renderer.root.findByProps({ iconName: "Accept" }).props.onClick();
    });

    expect(renderer.root.findByProps({ role: "alert" }).findByType("span").children).toContain("Unable to create ticket");
    expect(renderer.root.findByType("form")).toBeDefined();
  });
});
