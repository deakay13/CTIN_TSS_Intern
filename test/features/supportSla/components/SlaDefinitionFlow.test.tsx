import * as React from "react";
import { act, create } from "react-test-renderer";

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

import { SlaDefinitionFlow } from "@features/supportSla/components/forms/SlaDefinitionFlow";

const calendar = {
  id: 10,
  code: "CAL-BH",
  name: "Giờ hành chính",
  timeZone: "Asia/Ho_Chi_Minh",
  workingPeriods: [{
    weekday: "Monday" as const,
    startMinuteOfDay: 480,
    endMinuteOfDay: 1020,
  }],
  holidays: [],
  status: "Published" as const,
  isActive: true,
};

describe("SlaDefinitionFlow", () => {
  it("exposes the incident severity dropdown and publishes the selected value", async () => {
    const onPublish = jest.fn().mockResolvedValue(false);
    let renderer: ReturnType<typeof create>;

    await act(async () => {
      renderer = create(React.createElement(SlaDefinitionFlow, {
        open: true,
        calendars: [calendar],
        severityOptions: ["Low", "Medium", "Critical"],
        onCancel: jest.fn(),
        onPublish,
      }));
    });

    const severityField = renderer!.root.findAllByProps({
      "data-component": "dropdown-field",
    }).find((field) => field.props.label === "Mức độ sự cố");

    expect(severityField?.props.required).toBe(true);
    expect(severityField?.props.options).toEqual([
      { value: "Low", label: "Low" },
      { value: "Medium", label: "Medium" },
      { value: "Critical", label: "Critical" },
    ]);

    act(() => renderer!.root.findAllByProps({
      "data-component": "custom-text-field",
    }).find((field) => field.props.label === "Mã SLA")?.props.onChange("SLA-CRIT"));
    act(() => severityField?.props.onChange("Critical"));
    act(() => renderer!.root.findAllByProps({
      "data-component": "dropdown-field",
    }).find((field) => field.props.label === "Lịch chính sách")?.props.onChange("10"));

    await act(async () => {
      renderer!.root.findByProps({
        "data-component": "sla-flow-shell",
      }).props.onSubmit();
      await Promise.resolve();
    });

    expect(onPublish).toHaveBeenCalledWith(expect.objectContaining({
      intent: "CreateNewCode",
      draft: expect.objectContaining({
        code: "SLA-CRIT",
        businessCalendarId: 10,
        severity: "Critical",
      }),
    }));
    renderer!.unmount();
  });
});
