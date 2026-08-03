import * as React from "react";
import { act, create } from "react-test-renderer";

import { TicketForm } from "@features/tickets/components/TicketForm/TicketForm";

jest.mock("@core/ui/buttons", () => ({
  ActionButton: () => null,
}));

jest.mock("@core/ui/InlineAlert", () => ({
  InlineAlert: () => null,
}));

jest.mock("@core/ui/fields", () => ({
  DropdownField: () => null,
}));

describe("TicketForm", () => {
  it("shows field-level messages for each invalid input instead of browser-native validation", async () => {
    const onSubmit = jest.fn();
    const renderer = create(
      React.createElement(TicketForm, {
        initialValues: {
          summary: "",
          description: "",
          requesterEmail: "not-an-email",
          source: "Portal",
          customerId: undefined,
          supportProjectId: undefined,
          severityId: undefined,
          priority: undefined,
          severity: "Medium",
        },
        supportProjects: [{ id: 10, label: "Project A" }],
        supportCustomers: [{ id: 20, label: "Customer A" }],
        onSubmit,
      }),
    );

    await act(async () => {
      renderer.root.findByType("form").props.onSubmit({ preventDefault: jest.fn() });
    });

    const messages = renderer.root.findAllByType("li").map((item) => String(item.children.join("")));
    expect(messages.some((message) => message.startsWith("Vui l"))).toBe(true);
    expect(messages).toHaveLength(8);
    expect(messages.some((message) => message.includes("Customer"))).toBe(true);
    expect(messages.some((message) => message.includes("Project"))).toBe(true);
    expect(messages.some((message) => message.includes("Severity"))).toBe(true);
    expect(messages.some((message) => message.includes("Priority"))).toBe(true);
    expect(messages.some((message) => message.includes("loại phiếu"))).toBe(true);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
