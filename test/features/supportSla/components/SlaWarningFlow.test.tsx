import * as React from "react";
import { act, create } from "react-test-renderer";

jest.mock("@core/ui", () => {
  const ReactRenderer = require("react");
  return {
    MultiSelectDropdown: (props: unknown) => ReactRenderer.createElement(
      "multi-select-dropdown",
      { "data-component": "multi-select-dropdown", ...(props as object) },
    ),
  };
});

jest.mock("@core/ui/fields", () => {
  const ReactRenderer = require("react");
  return {
    CustomTextField: (props: unknown) => ReactRenderer.createElement(
      "custom-text-field",
      { "data-component": "custom-text-field", ...(props as object) },
    ),
    DropdownField: (props: unknown) => ReactRenderer.createElement(
      "dropdown-field",
      { "data-component": "dropdown-field", ...(props as object) },
    ),
  };
});

jest.mock("@features/supportSla/components/flow/SlaFlowShell", () => {
  const ReactRenderer = require("react");
  return {
    SlaFlowShell: (props: any) => ReactRenderer.createElement(
      "sla-flow-shell",
      { "data-component": "sla-flow-shell", ...props },
      props.children,
    ),
  };
});

import { SlaWarningFlow } from "@features/supportSla/components/forms/SlaWarningFlow";
import type {
  ISlaPolicyAdministrationRecord,
  ISlaWarningPolicyDefinition,
} from "@features/supportSla/models/ISlaPolicyAdministration";

const policies: readonly ISlaPolicyAdministrationRecord[] = [{
  id: 1,
  code: "SLA-01",
  name: "SLA 01",
  calendarType: "AlwaysOn",
  responseMinutes: 30,
  effectiveFrom: "2026-01-01T00:00:00.000Z",
  revisionLabel: "1.0",
  version: 1,
  status: "Published",
}];

const legacySeed: ISlaWarningPolicyDefinition = {
  id: 2,
  slaDefinitionId: 1,
  milestone: "Response",
  thresholdMinutes: 10,
  action: "Warn",
  recipientTargets: ["Assignee", "TeamLead", "Leadership"],
  notificationChannels: ["Email"],
  isActive: true,
  warningKey: "legacy-warning",
};

describe("SlaWarningFlow", () => {
  it.each([
    ["create", undefined],
    ["update", legacySeed],
  ])("does not expose Leadership in the %s recipient field", async (_mode, seed) => {
    let renderer: ReturnType<typeof create>;

    await act(async () => {
      renderer = create(React.createElement(SlaWarningFlow, {
        open: true,
        policies,
        seed,
        onCancel: jest.fn(),
        onSave: jest.fn().mockResolvedValue(false),
      }));
    });

    const recipientField = renderer!.root.findByProps({
      "data-component": "multi-select-dropdown",
    });
    expect(recipientField.props.options.map((option: { value: string }) => option.value)).toEqual([
      "Assignee",
      "TeamLead",
      "TicketCreator",
    ]);
    expect(recipientField.props.value).toEqual(["Assignee", "TeamLead"]);
    renderer!.unmount();
  });
});
