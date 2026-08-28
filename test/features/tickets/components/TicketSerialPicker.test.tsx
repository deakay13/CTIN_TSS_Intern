/**
 * @jest-environment jsdom
 */
import * as React from "react";
import { act, create } from "react-test-renderer";

import { TicketSerialPicker } from "@features/tickets/components/TicketForm/TicketSerialPicker";

describe("TicketSerialPicker", () => {
  it("debounces prefix filtering and resolves the selected serial", async () => {
    jest.useFakeTimers();
    const loadOptions = jest.fn().mockResolvedValue([
      { id: 1, label: "SFP GE module", serial: "AGM1903J0D3" },
      { id: 2, label: "SFP GE module", serial: "AGM1903J0D5" },
    ]);
    const onInputChange = jest.fn();
    const onCommit = jest.fn();
    const renderer = create(<TicketSerialPicker
      value="AGM1903"
      loadOptions={loadOptions}
      onInputChange={onInputChange}
      onCommit={onCommit}
    />);

    act(() => renderer.root.findByProps({ "aria-label": "Nhập hoặc chọn số sê-ri" }).props.onFocus());
    await act(async () => {
      jest.advanceTimersByTime(300);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(loadOptions).toHaveBeenCalledWith("AGM1903");
    const option = renderer.root.findAllByProps({ role: "option" })[0];
    act(() => option.props.onClick());
    expect(onInputChange).toHaveBeenCalledWith("AGM1903J0D3");
    expect(onCommit).toHaveBeenCalledWith("AGM1903J0D3");
    jest.useRealTimers();
  });

  it("does not query SharePoint before three serial characters are entered", async () => {
    jest.useFakeTimers();
    const loadOptions = jest.fn();
    const renderer = create(<TicketSerialPicker
      value="AG"
      loadOptions={loadOptions}
      onInputChange={jest.fn()}
      onCommit={jest.fn()}
    />);
    act(() => renderer.root.findByProps({ "aria-label": "Nhập hoặc chọn số sê-ri" }).props.onFocus());
    await act(async () => { jest.runOnlyPendingTimers(); });
    expect(loadOptions).not.toHaveBeenCalled();
    expect(renderer.root.findAllByProps({ role: "listbox" })).toHaveLength(0);
    jest.useRealTimers();
  });
});
