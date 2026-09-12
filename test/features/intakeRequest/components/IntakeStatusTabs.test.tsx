/**
 * @jest-environment jsdom
 */
import * as React from "react";
import { act, create, ReactTestRenderer } from "react-test-renderer";
import {
  IntakeStatusTabs,
  type IIntakeStatusTabItem,
} from "../../../../src/features/intakeRequest/components/IntakeFilter/IntakeStatusTabs";

const mockTabs: IIntakeStatusTabItem[] = [
  { id: "All", label: "Tất cả (26)" },
  { id: "ConfirmedPending", label: "Đã xác nhận (10)" },
  { id: "TicketCreated", label: "Đã tạo Ticket (13)" },
  { id: "Rejected", label: "Từ chối (2)" },
  { id: "Duplicate", label: "Trùng lặp (1)" },
  { id: "DisabledTab", label: "Vô hiệu hóa (0)", disabled: true },
];

describe("IntakeStatusTabs", () => {
  beforeEach(() => {
    // Provide a basic scrollIntoView polyfill for jsdom
    window.HTMLElement.prototype.scrollIntoView = jest.fn();
    window.HTMLElement.prototype.scrollBy = jest.fn();
  });

  it("renders all tabs correctly with role='tab'", () => {
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <IntakeStatusTabs
          tabs={mockTabs}
          activeId="All"
          onChange={jest.fn()}
        />
      );
    });

    const root = renderer.root;
    const tabButtons = root.findAllByProps({ role: "tab" });
    expect(tabButtons.length).toBe(mockTabs.length);

    // Verify first tab is selected
    expect(tabButtons[0].props["aria-selected"]).toBe(true);
    expect(tabButtons[0].props.tabIndex).toBe(0);

    // Verify second tab is not selected
    expect(tabButtons[1].props["aria-selected"]).toBe(false);
    expect(tabButtons[1].props.tabIndex).toBe(-1);
  });

  it("calls onChange when an inactive tab is clicked", () => {
    const onChange = jest.fn();
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <IntakeStatusTabs
          tabs={mockTabs}
          activeId="All"
          onChange={onChange}
        />
      );
    });

    const root = renderer.root;
    const tabButtons = root.findAllByProps({ role: "tab" });

    // Click "Đã xác nhận (10)"
    act(() => {
      tabButtons[1].props.onClick();
    });

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("ConfirmedPending");
  });

  it("does not call onChange when a disabled tab is clicked", () => {
    const onChange = jest.fn();
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <IntakeStatusTabs
          tabs={mockTabs}
          activeId="All"
          onChange={onChange}
        />
      );
    });

    const root = renderer.root;
    const disabledButton = root.findByProps({ "data-tab-id": "DisabledTab" });

    act(() => {
      disabledButton.props.onClick();
    });

    expect(onChange).not.toHaveBeenCalled();
  });

  it("supports keyboard navigation with ArrowRight and ArrowLeft", () => {
    const onChange = jest.fn();
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <IntakeStatusTabs
          tabs={mockTabs}
          activeId="All"
          onChange={onChange}
        />
      );
    });

    const root = renderer.root;
    const tabButtons = root.findAllByProps({ role: "tab" });

    // Press ArrowRight on first tab
    const preventDefault = jest.fn();
    act(() => {
      tabButtons[0].props.onKeyDown({
        key: "ArrowRight",
        preventDefault,
      });
    });

    expect(preventDefault).toHaveBeenCalled();
    expect(onChange).toHaveBeenCalledWith("ConfirmedPending");

    // Press ArrowLeft on first tab -> wraps around to last non-disabled or prev
    onChange.mockClear();
    act(() => {
      tabButtons[1].props.onKeyDown({
        key: "ArrowLeft",
        preventDefault,
      });
    });

    expect(onChange).toHaveBeenCalledWith("All");
  });

  it("renders tablist container with accessible label", () => {
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <IntakeStatusTabs
          tabs={mockTabs}
          activeId="TicketCreated"
          onChange={jest.fn()}
        />
      );
    });

    const root = renderer.root;
    const tablist = root.findByProps({ role: "tablist" });
    expect(tablist).toBeDefined();
    expect(tablist.props["aria-label"]).toBe("Danh sách trạng thái tiếp nhận yêu cầu");

    const activeTab = root.findByProps({ "data-tab-id": "TicketCreated" });
    expect(activeTab.props["aria-selected"]).toBe(true);
  });
});
