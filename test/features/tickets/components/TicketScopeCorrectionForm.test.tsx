import * as React from "react";
import { act, create } from "react-test-renderer";

jest.mock("@core/ui/buttons", () => {
  const ReactRenderer = require("react");
  return {
    ActionButton: (props: any) => ReactRenderer.createElement("button", props, props.label),
  };
});

jest.mock("@core/ui/fields", () => {
  const ReactRenderer = require("react");
  return {
    DropdownField: (props: any) => ReactRenderer.createElement("dropdown-field", props),
  };
});

jest.mock("@core/ui/fields/CustomTextField", () => {
  const ReactRenderer = require("react");
  return {
    __esModule: true,
    default: (props: any) => ReactRenderer.createElement("custom-text-field", props),
  };
});

jest.mock("@core/ui/InlineAlert", () => ({
  InlineAlert: () => null,
}));

import { TicketScopeCorrectionForm } from "@features/tickets/components/TicketActionPanel/TicketScopeCorrectionForm";
import type { ITicket } from "@features/tickets/models/ITicket";

describe("TicketScopeCorrectionForm", () => {
  it("preserves existing canonical Project and Device while the initial catalogs load", async () => {
    const ticket: ITicket = {
      id: 18,
      ticketNumber: "TSS-202608-0018",
      source: "Portal",
      status: "New",
      summary: "OutOfScope ticket",
      requesterEmail: "tester02@ctin.vn",
      customerId: 52,
      supportProjectId: 101,
      assetId: 901,
      version: '"4"',
    };
    const catalogAdapter = {
      loadCustomers: jest.fn().mockResolvedValue([{ id: 52, label: "Customer 52" }]),
      loadProjects: jest.fn().mockResolvedValue([{ id: 101, customerId: 52, label: "Project 101" }]),
      loadDevices: jest.fn().mockResolvedValue([{ id: 901, label: "Device 901", serialNumber: "SN-901" }]),
    } as any;

    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(React.createElement(TicketScopeCorrectionForm, {
        ticket,
        catalogAdapter,
        onBack: jest.fn(),
        onSubmit: jest.fn(),
        onSuccess: jest.fn(),
        onError: jest.fn(),
      }));
      await new Promise((resolve) => setTimeout(resolve, 10));
    });

    const dropdowns = renderer!.root.findAllByType("dropdown-field" as any);
    expect(dropdowns.map((field) => field.props.value)).toEqual(["52", "101", "901"]);
    expect(catalogAdapter.loadProjects).toHaveBeenCalledWith(52);
    expect(catalogAdapter.loadDevices).toHaveBeenCalledWith(101);
    renderer!.unmount();
  });
});
