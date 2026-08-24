import * as React from "react";
import { create } from "react-test-renderer";

jest.mock("@core/ui/fields", () => {
  const ReactRenderer = require("react");
  return {
    DropdownField: (props: unknown) => ReactRenderer.createElement("dropdown-field", { "data-component": "dropdown-field", ...(props as object) }),
  };
});
jest.mock("@core/ui/InlineAlert", () => {
  const ReactRenderer = require("react");
  return {
    InlineAlert: (props: unknown) => ReactRenderer.createElement("inline-alert", { "data-component": "inline-alert", ...(props as object) }),
  };
});
jest.mock("@features/tickets/components/TicketForm/PriorityComboBoxField", () => {
  const ReactRenderer = require("react");
  return {
    PriorityComboBoxField: (props: unknown) => ReactRenderer.createElement("priority-field", props),
  };
});

import { TicketTechnicalClassificationForm } from "@features/tickets/components/TicketActionPanel/TicketTechnicalClassificationForm";

describe("TicketTechnicalClassificationForm SLA-scoped Severity", () => {
  it("shows only severities returned by the current Project SLA coverage", () => {
    const renderer = create(React.createElement(TicketTechnicalClassificationForm, {
      values: { severityId: 1, ticketType: "Incident", priority: "P1" },
      originalSeverityId: 1,
      originalSeverityLabel: "Mức 1",
      severities: [{ id: 3, code: "SVRT-03", label: "Cao" }],
      ticketTypes: [],
      onChange: jest.fn(),
    }));

    const severityField = renderer.root.findAllByProps({ "data-component": "dropdown-field" })[0];
    expect(severityField.props.options).toEqual([
      { value: "3", label: "Cao" },
    ]);
    expect(severityField.props.options).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ value: "1" }),
    ]));
    expect(severityField.props.value).toBe("");
    renderer.unmount();
  });

  it("does not expose the raw Severity ID while Project SLA coverage is loading", () => {
    const renderer = create(React.createElement(TicketTechnicalClassificationForm, {
      values: { severityId: 1, ticketType: "Incident", priority: "P1" },
      severities: [],
      ticketTypes: [],
      isLoadingSeverities: true,
      onChange: jest.fn(),
    }));

    const severityField = renderer.root.findAllByProps({ "data-component": "dropdown-field" })[0];
    expect(severityField.props.value).toBe("");
    expect(severityField.props.disabled).toBe(true);
    renderer.unmount();
  });

  it("disables Severity selection and explains when the Project has no effective mapping", () => {
    const message = "Dự án PRJ-01 chưa có mapping SLA đang hiệu lực.";
    const renderer = create(React.createElement(TicketTechnicalClassificationForm, {
      values: { severityId: 1, ticketType: "Incident", priority: "P1" },
      severities: [],
      ticketTypes: [],
      severityConfigurationMessage: message,
      onChange: jest.fn(),
    }));

    expect(renderer.root.findAllByProps({ "data-component": "dropdown-field" })[0].props.disabled).toBe(true);
    expect(renderer.root.findByProps({ "data-component": "inline-alert" }).props.message).toBe(message);
    renderer.unmount();
  });
});
