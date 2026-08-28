/**
 * @jest-environment jsdom
 */
import * as React from "react";
import { act, create } from "react-test-renderer";

import { TicketDevicePicker } from "@features/tickets/components/TicketForm/TicketDevicePicker";
import { TicketScopeFields } from "@features/tickets/components/TicketForm/TicketScopeFields";

describe("TicketDevicePicker", () => {
  it("shows every Project linked to the resolved serial even across Customers", () => {
    const renderer = create(React.createElement(TicketScopeFields, {
      values: { customerId: 52, supportProjectId: 101, deviceId: 901, serial: "SN-901" },
      errors: {},
      customers: [{ id: 52, label: "Khách hàng A" }, { id: 53, label: "Khách hàng B" }],
      projects: [
        { id: 101, customerId: 52, label: "Dự án A" },
        { id: 102, customerId: 53, label: "Dự án B" },
        { id: 103, customerId: 52, label: "Dự án không gắn thiết bị" },
      ],
      devices: [{ id: 901, label: "Router", serial: "SN-901", supportProjectId: 101 }],
      serialProjectIds: [101, 102],
      loadSerialOptions: jest.fn().mockResolvedValue([]),
      loadDeviceOptions: jest.fn(),
      onCheckSerial: jest.fn(),
      onChange: jest.fn(),
    }));

    const projectField = renderer.root.findByProps({ label: "Dự án" });
    expect(projectField.props.options).toEqual([
      { value: "101", label: "Dự án A" },
      { value: "102", label: "Dự án B" },
    ]);
  });

  it("applies a lazy-loaded device selection atomically", () => {
    const onChange = jest.fn();
    const onDeviceSelected = jest.fn();
    const renderer = create(React.createElement(TicketScopeFields, {
      values: { customerId: 52, supportProjectId: 101, serial: "" },
      errors: {},
      customers: [{ id: 52, label: "MBF" }],
      projects: [{ id: 101, customerId: 52, label: "Dự án miền Nam" }],
      devices: [{ id: 901, label: "Router trung tâm", serial: "SN-901", supportProjectId: 101 }],
      loadDeviceOptions: jest.fn(),
      onCheckSerial: jest.fn(),
      onDeviceSelected,
      onChange,
    }));

    act(() => renderer.root.findByType(TicketDevicePicker).props.onChange({
      id: 901,
      label: "Router trung tâm",
      serial: "SN-901",
      supportProjectId: 101,
    }));

    expect(onDeviceSelected).toHaveBeenCalledWith(expect.objectContaining({ id: 901, serial: "SN-901" }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("does not reload when the parent provides a new load callback", async () => {
    jest.useFakeTimers();
    const consoleInfo = jest.spyOn(console, "info").mockImplementation(() => undefined);
    const loadOptions = jest.fn().mockResolvedValue({ options: [] });
    const createPicker = (loader: React.ComponentProps<typeof TicketDevicePicker>["loadOptions"]) => React.createElement(TicketDevicePicker, {
      projectId: 101,
      loadOptions: loader,
      onChange: jest.fn(),
    });

    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(createPicker(loadOptions));
    });
    act(() => {
      renderer!.root.findByProps({ "aria-label": "Chọn thiết bị" }).props.onClick();
    });
    await act(async () => {
      jest.advanceTimersByTime(1);
      await Promise.resolve();
    });

    renderer!.update(createPicker((keyword, nextLink) => loadOptions(keyword, nextLink)));
    await act(async () => {
      jest.runOnlyPendingTimers();
      await Promise.resolve();
    });

    expect(loadOptions).toHaveBeenCalledTimes(1);
    expect(consoleInfo).toHaveBeenCalledWith(expect.stringContaining('"event":"TICKET_DEVICE_PICKER_LOAD"'));
    consoleInfo.mockRestore();
    jest.useRealTimers();
  });
});
