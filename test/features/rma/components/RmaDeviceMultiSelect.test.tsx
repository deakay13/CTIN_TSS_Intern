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
  test("keeps selected Devices visible before any search", () => {
    const renderer = create(<RmaDeviceMultiSelect
      deviceOptions={options}
      filteredOptions={[]}
      onSearchChange={jest.fn()}
      onToggle={jest.fn()}
      bulkItemDrafts={{}}
      onBulkItemFieldChange={jest.fn()}
      search=""
      selectedDeviceIds={[501]}
    />);

    expect(renderer.root.findByProps({ "data-device-id": 501 })).toBeDefined();
    expect(renderedText(renderer.toJSON())).toContain("Thiết bị đã chọn");
    expect(renderedText(renderer.toJSON())).toContain("Nhập ít nhất 2 ký tự để tìm thêm thiết bị");
  });

  test("renders searchable eligible rows, textual blocked reasons, and selected count", () => {
    const renderer = create(<RmaDeviceMultiSelect
      deviceOptions={options}
      filteredOptions={options}
      onSearchChange={jest.fn()}
      onToggle={jest.fn()}
      bulkItemDrafts={{ 501: { vendorSrNumber: "SR-501", vendorRmaNumber: "RMA-501" } }}
      onBulkItemFieldChange={jest.fn()}
      search=""
      selectedDeviceIds={[501, 502]}
    />);

    const content = renderedText(renderer.toJSON());
    expect(content).toContain("2/2 thiết bị đã chọn");
    expect(content).toContain("Thiết bị của Ticket");
    expect(content).toContain("Đã có RMA đang hoạt động");
    expect(renderer.root.findByProps({ "aria-label": "Tìm thiết bị" })).toBeDefined();
  });

  test("blocks disabled Device selection", () => {
    const onToggle = jest.fn();
    const renderer = create(<RmaDeviceMultiSelect
      deviceOptions={options}
      filteredOptions={options}
      onSearchChange={jest.fn()}
      onToggle={onToggle}
      bulkItemDrafts={{}}
      onBulkItemFieldChange={jest.fn()}
      search=""
      selectedDeviceIds={[]}
    />);

    expect(renderer.root.findByProps({ "data-device-id": 503 }).props["aria-disabled"]).toBe(true);
    act(() => renderer.root.findByProps({ "data-device-id": 503 }).props.onClick());
    expect(onToggle).not.toHaveBeenCalled();
  });

  test("renders per-device SR and RMA inputs for selected rows", () => {
    const onBulkItemFieldChange = jest.fn();
    const renderer = create(<RmaDeviceMultiSelect
      deviceOptions={options}
      filteredOptions={options}
      onSearchChange={jest.fn()}
      onToggle={jest.fn()}
      bulkItemDrafts={{ 501: { vendorSrNumber: "SR-501", vendorRmaNumber: "RMA-501" } }}
      onBulkItemFieldChange={onBulkItemFieldChange}
      search=""
      selectedDeviceIds={[501]}
    />);

    const srInput = renderer.root.findByProps({ "aria-label": "Mã SR hãng cho serial SER-1" });
    const rmaInput = renderer.root.findByProps({ "aria-label": "Mã RMA hãng cho serial SER-1" });
    expect(srInput.props.value).toBe("SR-501");
    expect(rmaInput.props.value).toBe("RMA-501");
    expect(renderer.root.findAllByProps({ "aria-label": "Mã SR hãng cho serial SER-2" })).toHaveLength(0);

    act(() => srInput.props.onChange({ target: { value: "SR-501-A" } }));
    expect(onBulkItemFieldChange).toHaveBeenCalledWith(501, "vendorSrNumber", "SR-501-A");
  });
});
