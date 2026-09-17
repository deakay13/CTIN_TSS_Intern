/**
 * @jest-environment jsdom
 */
import * as React from "react";
import { act, create, ReactTestRenderer } from "react-test-renderer";
import { IntakeFilter } from "../../../../src/features/intakeRequest/components/IntakeFilter/IntakeFilter";

jest.mock("../../../../src/features/intakeRequest/components/IntakeFilter/IntakeStatusTabs", () => ({
  IntakeStatusTabs: (props: any) => (
    <div data-testid="intake-status-tabs">
      {props.tabs.map((tab: any) => (
        <button key={tab.id} type="button" data-tab-id={tab.id} onClick={() => props.onChange(tab.id)}>
          {tab.label}
        </button>
      ))}
    </div>
  ),
}));

jest.mock("../../../../src/core/ui/DateField/DateField", () => ({
  __esModule: true,
  default: (props: any) => <div data-field-label={props.label} />,
}));

jest.mock("../../../../src/core/ui/fields/DropdownField", () => ({
  __esModule: true,
  default: (props: any) => (
    <div
      data-testid="dropdown-field"
      data-field-label={props.label}
      data-field-placeholder={props.placeholder}
      data-options-count={props.options?.length}
    />
  ),
}));

jest.mock("../../../../src/core/ui/pager/Pager", () => ({
  __esModule: true,
  default: () => <div data-testid="pager" />,
}));

jest.mock("../../../../src/core/ui/SearchBox/SearchBox", () => ({
  __esModule: true,
  default: (props: any) => <input data-testid="search-box" aria-label="Tìm kiếm" placeholder={props.placeholder} value={props.value} readOnly />,
}));

jest.mock("@fluentui/react", () => ({
  Icon: (props: any) => <i data-icon-name={props.iconName} />,
}));

describe("IntakeFilter", () => {
  it("renders and selects the Chưa phản hồi Email tab with its count", () => {
    const onSelectStatus = jest.fn();
    let renderer!: ReactTestRenderer;

    act(() => {
      renderer = create(
        <IntakeFilter
          selectedStatus="All"
          onSelectStatus={onSelectStatus}
          statusCounts={{
            all: 26,
            confirmedPending: 10,
            ticketCreated: 13,
            rejected: 2,
            duplicate: 1,
            needsInfo: 7,
            unreplied: 2,
          }}
          selectedSource="All"
          onSelectSource={jest.fn()}
          selectedLevel="All"
          onSelectLevel={jest.fn()}
          dateRange={[null, null]}
          onDateRangeChange={jest.fn()}
          searchKeyword=""
          onSearchChange={jest.fn()}
          onResetFilters={jest.fn()}
          currentPage={1}
          totalPages={1}
          totalItems={26}
          onPageChange={jest.fn()}
        />
      );
    });

    const unrepliedTab = renderer.root.findByProps({ "data-tab-id": "Unreplied" });
    expect(unrepliedTab.props.children).toBe("Chưa phản hồi Email (2)");

    act(() => {
      unrepliedTab.props.onClick();
    });
    expect(onSelectStatus).toHaveBeenCalledWith("Unreplied");
  });

  it("renders search box and dropdown without top labels, matching compact capability matrix style", () => {
    let renderer!: ReactTestRenderer;

    act(() => {
      renderer = create(
        <IntakeFilter
          selectedStatus="All"
          onSelectStatus={jest.fn()}
          statusCounts={{
            all: 10,
            confirmedPending: 2,
            ticketCreated: 5,
            rejected: 1,
            duplicate: 2,
            needsInfo: 0,
            unreplied: 0,
          }}
          selectedSource="All"
          onSelectSource={jest.fn()}
          selectedLevel="All"
          onSelectLevel={jest.fn()}
          dateRange={[null, null]}
          onDateRangeChange={jest.fn()}
          searchKeyword=""
          onSearchChange={jest.fn()}
          onResetFilters={jest.fn()}
          currentPage={1}
          totalPages={1}
          totalItems={10}
          onPageChange={jest.fn()}
        />
      );
    });

    const searchBox = renderer.root.findByProps({ "data-testid": "search-box" });
    expect(searchBox.props.placeholder).toBe("Tìm kiếm mã, người gửi, tiêu đề, email...");

    const labels = renderer.root.findAllByType("label");
    const searchLabel = labels.find((l) => l.props.children === "Tìm kiếm");
    expect(searchLabel).toBeUndefined();

    const dropdown = renderer.root.findByProps({ "data-testid": "dropdown-field" });
    expect(dropdown.props["data-field-label"]).toBeUndefined();
    expect(dropdown.props["data-field-placeholder"]).toBe("Tất cả kênh tiếp nhận");
  });

  it("declares desktop, intermediate desktop, tablet and mobile responsive layout checkpoints with paired date fields", () => {
    const fs = require("fs");
    const path = require("path");
    const scssPath = path.resolve(__dirname, "../../../../src/features/intakeRequest/components/IntakeFilter/IntakeFilter.module.scss");
    const scss = fs.readFileSync(scssPath, "utf8");

    expect(scss).toContain("@media (min-width: 1025px) and (max-width: 1279px)");
    expect(scss).toContain("@media (min-width: 769px) and (max-width: 1024px)");
    expect(scss).toContain("@media (max-width: 768px)");
    expect(scss).toContain("calc(50% - 6px)");
    expect(scss).toContain("calc(50% - 5px)");
    expect(scss).toContain("white-space: nowrap");
  });
});
