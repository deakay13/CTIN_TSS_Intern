/**
 * @jest-environment jsdom
 */
import * as React from "react";
import { readFileSync } from "fs";
import { join } from "path";
import { act, create } from "react-test-renderer";

import { TicketSerialPicker } from "@features/tickets/components/TicketForm/TicketSerialPicker";

describe("TicketSerialPicker", () => {
  it("keeps both serial and severity loading indicators rotating", () => {
    const stylesheet = readFileSync(
      join(process.cwd(), "src/features/tickets/styles/TicketForm.module.scss"),
      "utf8",
    );
    const severityLoadingRule = stylesheet.match(/\.selectFieldLoading[\s\S]*?animation:\s*spin\s+0\.75s\s+linear\s+infinite([^;]*);/);
    const serialLoadingRule = stylesheet.match(/\.serialPickerSpin\s*{[\s\S]*?animation:\s*serialPickerRotate\s+0\.75s\s+linear\s+infinite([^;]*);/);

    expect(severityLoadingRule).not.toBeNull();
    expect(serialLoadingRule).not.toBeNull();
    expect(severityLoadingRule![1]).toContain("!important");
    expect(serialLoadingRule![1]).toContain("!important");
    expect(stylesheet).not.toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?animation:\s*none;/);
  });

  it("shows the loading ring only while checking the serial", () => {
    const props = {
      value: "SN-123",
      loadOptions: jest.fn().mockResolvedValue([]),
      onInputChange: jest.fn(),
      onCommit: jest.fn(),
    };
    const renderer = create(<TicketSerialPicker {...props} status="checking" />);
    expect(renderer.root.findAllByType("span").some((node) =>
      String(node.props.className || "").includes("serialPickerSpin"))).toBe(true);

    act(() => renderer.update(<TicketSerialPicker {...props} status="found" />));
    expect(renderer.root.findAllByType("span").some((node) =>
      String(node.props.className || "").includes("serialPickerSpin"))).toBe(false);
  });

  beforeEach(() => {
    window.sessionStorage.clear();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("matches the device picker flow while debouncing serial filtering", async () => {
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

    act(() => renderer.root.findByProps({ "aria-label": "Chọn số sê-ri" }).props.onClick());
    const searchInput = renderer.root.findByProps({ "aria-label": "Tìm số sê-ri" });
    act(() => searchInput.props.onChange({ target: { value: "AGM1903" } }));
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

    act(() => renderer.unmount());
    const reopenedRenderer = create(<TicketSerialPicker
      value=""
      loadOptions={loadOptions}
      onInputChange={jest.fn()}
      onCommit={jest.fn()}
    />);
    act(() => reopenedRenderer.root.findByProps({ "aria-label": "Chọn số sê-ri" }).props.onClick());
    expect(JSON.stringify(reopenedRenderer.toJSON())).toContain("Số sê-ri đã chọn gần đây");
    expect(JSON.stringify(reopenedRenderer.toJSON())).toContain("AGM1903J0D3");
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
    act(() => renderer.root.findByProps({ "aria-label": "Chọn số sê-ri" }).props.onClick());
    const searchInput = renderer.root.findByProps({ "aria-label": "Tìm số sê-ri" });
    act(() => searchInput.props.onChange({ target: { value: "AG" } }));
    await act(async () => { jest.runOnlyPendingTimers(); });
    expect(loadOptions).not.toHaveBeenCalled();
    expect(renderer.root.findAllByProps({ role: "listbox" })).toHaveLength(1);
    expect(JSON.stringify(renderer.toJSON())).toContain("Cần nhập thêm 1 ký tự để tìm số sê-ri.");
  });

  it("allows confirming a serial that is not in the catalog", async () => {
    jest.useFakeTimers();
    const loadOptions = jest.fn().mockResolvedValue([]);
    const onInputChange = jest.fn();
    const onCommit = jest.fn();
    const renderer = create(<TicketSerialPicker
      value=""
      loadOptions={loadOptions}
      onInputChange={onInputChange}
      onCommit={onCommit}
    />);

    act(() => renderer.root.findByProps({ "aria-label": "Chọn số sê-ri" }).props.onClick());
    const searchInput = renderer.root.findByProps({ "aria-label": "Tìm số sê-ri" });
    act(() => searchInput.props.onChange({ target: { value: "AGM9999" } }));
    await act(async () => {
      jest.advanceTimersByTime(300);
      await Promise.resolve();
      await Promise.resolve();
    });

    const fallback = renderer.root.findByProps({ role: "option" });
    expect(String(fallback.props.children)).toContain("AGM9999");
    act(() => fallback.props.onClick());
    expect(onInputChange).toHaveBeenCalledWith("AGM9999");
    expect(onCommit).toHaveBeenCalledWith("AGM9999");
  });

  it("allows clearing an out-of-scope serial and entering another one", () => {
    const onInputChange = jest.fn();
    const onCommit = jest.fn();
    const renderer = create(<TicketSerialPicker
      value="TOC-OUT-001"
      status="notFound"
      loadOptions={jest.fn()}
      onInputChange={onInputChange}
      onCommit={onCommit}
    />);

    const clearButton = renderer.root.findByProps({ "aria-label": "Xóa số sê-ri" });
    act(() => clearButton.props.onClick({ stopPropagation: jest.fn() }));

    expect(onInputChange).toHaveBeenCalledWith("");
    expect(onCommit).not.toHaveBeenCalled();
    renderer.update(<TicketSerialPicker
      value=""
      status="idle"
      loadOptions={jest.fn()}
      onInputChange={onInputChange}
      onCommit={onCommit}
    />);
    expect(renderer.root.findAllByProps({ "aria-label": "Xóa số sê-ri" })).toHaveLength(0);
  });

  it("clears the selected serial from the keyboard without starting a lookup", () => {
    const onInputChange = jest.fn();
    const renderer = create(<TicketSerialPicker
      value="TOC-OUT-002"
      status="notFound"
      loadOptions={jest.fn()}
      onInputChange={onInputChange}
      onCommit={jest.fn()}
    />);

    const control = renderer.root.findByProps({ "aria-label": "Chọn số sê-ri" });
    act(() => control.props.onKeyDown({ key: "Backspace", preventDefault: jest.fn() }));

    expect(onInputChange).toHaveBeenCalledWith("");
  });

  it("limits remote serial suggestions to twenty options", async () => {
    jest.useFakeTimers();
    const loadOptions = jest.fn().mockResolvedValue(Array.from({ length: 25 }, (_, index) => ({
      id: index + 1,
      label: `Thiết bị ${index + 1}`,
      serial: `AGM${String(index + 1).padStart(4, "0")}`,
    })));
    const renderer = create(<TicketSerialPicker
      value=""
      loadOptions={loadOptions}
      onInputChange={jest.fn()}
      onCommit={jest.fn()}
    />);

    act(() => renderer.root.findByProps({ "aria-label": "Chọn số sê-ri" }).props.onClick());
    const searchInput = renderer.root.findByProps({ "aria-label": "Tìm số sê-ri" });
    act(() => searchInput.props.onChange({ target: { value: "AGM" } }));
    await act(async () => {
      jest.advanceTimersByTime(300);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(renderer.root.findAllByProps({ role: "option" })).toHaveLength(20);
  });

  it("shows at most five recent serials from the current browser session", () => {
    window.sessionStorage.setItem("ctin-tss.ticket.recent-serials", JSON.stringify(
      Array.from({ length: 6 }, (_, index) => ({ serial: `RECENT-${index + 1}` })),
    ));
    const renderer = create(<TicketSerialPicker
      value=""
      loadOptions={jest.fn()}
      onInputChange={jest.fn()}
      onCommit={jest.fn()}
    />);

    act(() => renderer.root.findByProps({ "aria-label": "Chọn số sê-ri" }).props.onClick());

    expect(renderer.root.findAllByProps({ role: "option" })).toHaveLength(5);
    expect(JSON.stringify(renderer.toJSON())).not.toContain("RECENT-6");
  });
});
