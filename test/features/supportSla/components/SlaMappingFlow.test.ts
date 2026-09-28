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

jest.mock("@core/ui", () => {
  const ReactRenderer = require("react");
  return {
    MultiSelectDropdown: (props: unknown) => ReactRenderer.createElement(
      "multi-select-dropdown",
      { "data-component": "multi-select-dropdown", ...(props as object) },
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

import { SlaMappingFlow } from "@features/supportSla/components/forms/SlaMappingFlow";
import type { ISlaPolicyAdministrationRecord } from "@features/supportSla/models/ISlaPolicyAdministration";

const policy = (
  id: number,
  code: string,
  severity?: string,
  name = code,
): ISlaPolicyAdministrationRecord => ({
  id,
  code,
  name,
  severity,
  severityId: severity ? id + 100 : undefined,
  calendarType: "AlwaysOn",
  responseMinutes: 30,
  effectiveFrom: "2020-01-01T00:00:00.000Z",
  effectiveTo: "2099-01-01T00:00:00.000Z",
  revisionLabel: "1.0",
  version: 1,
  status: "Published",
});

describe("SlaMappingFlow", () => {
  it("derives mapping Severity from the selected published SLA", async () => {
    const onSave = jest.fn().mockResolvedValue(false);
    let renderer: ReturnType<typeof create>;

    await act(async () => {
      renderer = create(React.createElement(SlaMappingFlow, {
        open: true,
        policies: [
          policy(7, "SLA-MEDIUM", "Medium", "Out of scope"),
          policy(8, "SLA-NO-SEVERITY"),
        ],
        projects: [{
          id: 21,
          code: "PRJ-21",
          name: "Project 21",
          customerId: 11,
          customerCode: "CUS-11",
          customerName: "Customer 11",
          serviceStartDate: "2026-01-01",
          serviceEndDate: "2026-12-31",
        }],
        onCancel: jest.fn(),
        onSave,
      }));
    });

    const dropdowns = renderer!.root.findAllByProps({
      "data-component": "dropdown-field",
    });
    expect(dropdowns).toHaveLength(2);
    expect(dropdowns[1].props.label).toBe("SLA đã phát hành");
    expect(dropdowns[1].props.options).toEqual([
      { value: "7", label: "Out of scope - Medium" },
    ]);

    const projectPicker = renderer!.root.findByProps({
      "data-component": "multi-select-dropdown",
    });
    act(() => dropdowns[0].props.onChange("id:11"));
    act(() => projectPicker.props.onChange(["21"]));
    act(() => dropdowns[1].props.onChange("7"));

    const severityField = renderer!.root.findAllByProps({
      "data-component": "custom-text-field",
    }).find((field) => field.props.label === "Mức độ sự cố");
    expect(severityField?.props.readOnly).toBe(true);
    expect(severityField?.props.value).toBe("Medium");

    const effectiveFromField = renderer!.root.findAllByProps({
      "data-component": "custom-text-field",
    }).find((field) => field.props.label === "Hiệu lực từ (tự động)");
    expect(effectiveFromField?.props.readOnly).toBe(true);
    expect(effectiveFromField?.props.value).toBe(new Date().toISOString().slice(0, 10));

    const effectiveToField = renderer!.root.findAllByProps({
      "data-component": "custom-text-field",
    }).find((field) => field.props.label === "Hiệu lực đến riêng của liên kết");
    expect(effectiveToField?.props.required).toBeUndefined();
    expect(effectiveToField?.props.value).toBe("");
    expect(effectiveToField?.props.placeholder).toBe("Để trống = không giới hạn riêng");

    const actualEffectiveToField = renderer!.root.findAllByProps({
      "data-component": "custom-text-field",
    }).find((field) => field.props.label === "Hiệu lực thực tế đến");
    expect(actualEffectiveToField?.props.readOnly).toBe(true);
    expect(actualEffectiveToField?.props.value).toBe("2026-12-31");

    await act(async () => {
      renderer!.root.findByProps({
        "data-component": "sla-flow-shell",
      }).props.onSubmit();
      await Promise.resolve();
    });

    expect(onSave).toHaveBeenCalledWith([expect.objectContaining({
        projectId: 21,
        slaDefinitionId: 7,
        severity: "Medium",
        severityId: 107,
      })]);
    renderer!.unmount();
  });

  it("allows creation without project contract dates and leaves EffectiveTo open-ended", async () => {
    const onSave = jest.fn().mockResolvedValue(false);
    let renderer: ReturnType<typeof create>;

    await act(async () => {
      renderer = create(React.createElement(SlaMappingFlow, {
        open: true,
        policies: [policy(7, "SLA-MEDIUM", "Medium")],
        projects: [{
          id: 22,
          code: "PRJ-22",
          name: "Project 22",
          customerId: 12,
          customerCode: "CUS-12",
          customerName: "Customer 12",
        }],
        onCancel: jest.fn(),
        onSave,
      }));
    });

    const dropdowns = renderer!.root.findAllByProps({
      "data-component": "dropdown-field",
    });
    const projectPicker = renderer!.root.findByProps({
      "data-component": "multi-select-dropdown",
    });
    act(() => dropdowns[0].props.onChange("id:12"));
    act(() => projectPicker.props.onChange(["22"]));
    act(() => dropdowns[1].props.onChange("7"));

    await act(async () => {
      renderer!.root.findByProps({
        "data-component": "sla-flow-shell",
      }).props.onSubmit();
      await Promise.resolve();
    });

    expect(onSave).toHaveBeenCalledWith([expect.objectContaining({
        projectId: 22,
        slaDefinitionId: 7,
      })]);
    expect(onSave.mock.calls[0][0][0]).not.toHaveProperty("effectiveTo");
    renderer!.unmount();
  });

  it("allows expired projects in the creation dropdown", async () => {
    const onSave = jest.fn().mockResolvedValue(false);
    let renderer: ReturnType<typeof create>;

    await act(async () => {
      renderer = create(React.createElement(SlaMappingFlow, {
        open: true,
        policies: [policy(7, "SLA-MEDIUM", "Medium")],
        projects: [
          {
            id: 23,
            code: "PRJ-23",
            name: "Project 23",
            customerId: 13,
            customerCode: "CUS-13",
            customerName: "Customer 13",
            serviceEndDate: "2026-08-29",
          },
          {
            id: 24,
            code: "PRJ-24",
            name: "Project 24",
            customerId: 13,
            customerCode: "CUS-13",
            customerName: "Customer 13",
            serviceEndDate: "2026-12-31",
          },
        ],
        onCancel: jest.fn(),
        onSave,
      }));
    });

    const dropdowns = renderer!.root.findAllByProps({
      "data-component": "dropdown-field",
    });
    const projectPicker = renderer!.root.findByProps({
      "data-component": "multi-select-dropdown",
    });
    act(() => dropdowns[0].props.onChange("id:13"));
    expect(projectPicker.props.options).toEqual([{
        value: "23",
        label: "PRJ-23 · Project 23",
      }, {
        value: "24",
        label: "PRJ-24 · Project 24",
      }]);
    act(() => projectPicker.props.onChange(["23"]));
    act(() => dropdowns[1].props.onChange("7"));

    await act(async () => {
      renderer!.root.findByProps({
        "data-component": "sla-flow-shell",
      }).props.onSubmit();
      await Promise.resolve();
    });

    expect(onSave).toHaveBeenCalledWith([
      expect.objectContaining({ projectId: 23, slaDefinitionId: 7 }),
    ]);

    renderer!.unmount();
  });

  it("filters projects by customer and submits one mapping for each selected project", async () => {
    const onSave = jest.fn().mockResolvedValue(false);
    let renderer: ReturnType<typeof create>;

    await act(async () => {
      renderer = create(React.createElement(SlaMappingFlow, {
        open: true,
        policies: [policy(7, "SLA-MEDIUM", "Medium")],
        projects: [
          { id: 31, code: "PRJ-31", name: "Project 31", customerId: 21, customerCode: "CUS-21", customerName: "Customer 21" },
          { id: 32, code: "PRJ-32", name: "Project 32", customerId: 21, customerCode: "CUS-21", customerName: "Customer 21" },
          { id: 33, code: "PRJ-33", name: "Project 33", customerId: 22, customerCode: "CUS-22", customerName: "Customer 22" },
        ],
        onCancel: jest.fn(),
        onSave,
      }));
    });

    const dropdowns = renderer!.root.findAllByProps({
      "data-component": "dropdown-field",
    });
    const projectPicker = renderer!.root.findByProps({
      "data-component": "multi-select-dropdown",
    });
    act(() => dropdowns[0].props.onChange("id:21"));
    expect(projectPicker.props.options).toEqual([
      { value: "31", label: "PRJ-31 · Project 31" },
      { value: "32", label: "PRJ-32 · Project 32" },
    ]);
    act(() => projectPicker.props.onChange(["31", "32"]));
    expect(renderer!.root.findByProps({ "aria-live": "polite" }).children.join(""))
      .toBe("Đã chọn 2 dự án");
    act(() => dropdowns[1].props.onChange("7"));

    await act(async () => {
      renderer!.root.findByProps({
        "data-component": "sla-flow-shell",
      }).props.onSubmit();
      await Promise.resolve();
    });

    expect(onSave).toHaveBeenCalledWith([
      expect.objectContaining({ projectId: 31, slaDefinitionId: 7 }),
      expect.objectContaining({ projectId: 32, slaDefinitionId: 7 }),
    ]);
    renderer!.unmount();
  });
});
