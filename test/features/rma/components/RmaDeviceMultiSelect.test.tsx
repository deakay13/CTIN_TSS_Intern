/** @jest-environment jsdom */
import * as React from "react";
import { act, create } from "react-test-renderer";

import { RmaDeviceMultiSelect } from "@features/rma/components/RmaDeviceMultiSelect";

const options = [
  { device: { id: 501, code: "DEV-1", name: "Router", serialNumber: "SER-1", vendorName: "Cisco" }, isTicketDevice: true, eligible: true },
  { device: { id: 502, code: "DEV-2", name: "Switch", serialNumber: "SER-2", vendorName: "Cisco" }, isTicketDevice: false, eligible: true },
  { device: { id: 503, code: "DEV-3", name: "Firewall", serialNumber: "SER-3", vendorName: "Fortinet" }, isTicketDevice: false, eligible: false, disabledReason: "ACTIVE_RMA_EXISTS", existingRmaCaseId: 91 },
] as any;

const renderedText = (value: any): string => {
  if (value === null || value === undefined) return "";
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(renderedText).join("");
  return renderedText(value.children);
};

describe("RmaDeviceMultiSelect", () => {
  test("renders searchable eligible rows, textual blocked reasons, and selected count", () => {
    const renderer = create(<RmaDeviceMultiSelect
      deviceOptions={options}
      filteredOptions={options}
      includeUnavailable
      onClear={jest.fn()}
      onIncludeUnavailableChange={jest.fn()}
      onSearchChange={jest.fn()}
      onSelectAll={jest.fn()}
      onToggle={jest.fn()}
      search=""
      selectedDeviceIds={[501, 502]}
    />);

    const content = renderedText(renderer.toJSON());
    expect(content).toContain("2/2 thiết bị đã chọn");
    expect(content).toContain("Thiết bị của Ticket");
    expect(content).toContain("Đã có RMA đang hoạt động");
    expect(renderer.root.findByProps({ "aria-label": "Tìm thiết bị" })).toBeDefined();
  });

  test("delegates filtered select-all and blocks disabled Device selection", () => {
    const onSelectAll = jest.fn();
    const onToggle = jest.fn();
    const renderer = create(<RmaDeviceMultiSelect
      deviceOptions={options}
      filteredOptions={options}
      includeUnavailable
      onClear={jest.fn()}
      onIncludeUnavailableChange={jest.fn()}
      onSearchChange={jest.fn()}
      onSelectAll={onSelectAll}
      onToggle={onToggle}
      search=""
      selectedDeviceIds={[]}
    />);

    act(() => renderer.root.findByProps({ "data-action": "select-all" }).props.onClick());
    expect(onSelectAll).toHaveBeenCalledTimes(1);
    expect(renderer.root.findByProps({ "data-device-id": 503 }).props["aria-disabled"]).toBe(true);
  });
});
