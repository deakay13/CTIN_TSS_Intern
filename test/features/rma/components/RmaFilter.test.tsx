/** @jest-environment jsdom */
import * as React from "react";
import { act, create } from "react-test-renderer";
import { RmaFilter } from "@features/rma/components/RmaFilter/RmaFilter";

describe("RmaFilter component", () => {
  const defaultProps = {
    keyword: "",
    onKeywordChange: jest.fn(),
    selectedStatus: "all",
    onStatusChange: jest.fn(),
    statusOptions: [
      { value: "all", label: "Tất cả trạng thái" },
      { value: "Draft", label: "Đang tạo" },
    ],
    selectedOutcome: "all",
    onOutcomeChange: jest.fn(),
    outcomeOptions: [
      { value: "all", label: "Tất cả kết quả" },
      { value: "Repair", label: "Sửa chữa" },
    ],
    advancedFilterCount: 0,
    onOpenAdvancedFilter: jest.fn(),
    selectedCount: 0,
    bulkSubmitDisabled: true,
    onBulkSubmit: jest.fn(),
    hasActiveFilters: false,
    onResetFilters: jest.fn(),
    totalItems: 42,
    activeChips: [],
    isMobile: false,
  };

  test("renders search box, dropdowns, and advanced filter button in toolbar", () => {
    let renderer: any;
    act(() => {
      renderer = create(<RmaFilter {...defaultProps} />);
    });

    const jsonStr = JSON.stringify(renderer.toJSON());

    // Placeholder
    expect(jsonStr).toContain("Mã RMA, SR, serial...");
    // Dropdown placeholders/labels
    expect(jsonStr).toContain("Tất cả trạng thái");
    expect(jsonStr).toContain("Tất cả kết quả");
    // Advanced filter button
    expect(jsonStr).toContain("Bộ lọc nâng cao");
    expect(jsonStr).toContain("Gửi hãng");
    // When no active filter, no chips row is rendered
    expect(jsonStr).not.toContain("Đang lọc theo:");
  });

  test("renders active filter chips and clear all button when filtering", () => {
    const onRemoveMock = jest.fn();
    const chips = [
      { id: "status", label: "Trạng thái: Đang tạo", onRemove: onRemoveMock },
      { id: "keyword", label: 'Từ khóa: "switch"', onRemove: jest.fn() },
    ];

    let renderer: any;
    act(() => {
      renderer = create(
        <RmaFilter
          {...defaultProps}
          keyword="switch"
          selectedStatus="Draft"
          hasActiveFilters={true}
          activeChips={chips}
          advancedFilterCount={2}
        />,
      );
    });

    const jsonStr = JSON.stringify(renderer.toJSON());
    expect(jsonStr).toContain("Đang lọc theo:");
    expect(jsonStr).toContain("Trạng thái: Đang tạo");
    expect(jsonStr).toContain("switch");
    expect(jsonStr).toContain("Xóa tất cả bộ lọc");
    // Filter count badge
    expect(jsonStr).toContain("2");
  });

  test("triggers advanced filter callback on button click", () => {
    const onOpenAdvancedFilter = jest.fn();
    let renderer: any;
    act(() => {
      renderer = create(
        <RmaFilter
          {...defaultProps}
          onOpenAdvancedFilter={onOpenAdvancedFilter}
        />,
      );
    });

    const button = renderer.root.findByProps({ "aria-label": "Mở bảng chọn bộ lọc nâng cao" });
    act(() => {
      button.props.onClick();
    });

    expect(onOpenAdvancedFilter).toHaveBeenCalledTimes(1);
  });

  test("shows selected count and triggers bulk submit beside advanced filter", () => {
    const onBulkSubmit = jest.fn();
    const renderer = create(<RmaFilter {...defaultProps} selectedCount={2} bulkSubmitDisabled={false} onBulkSubmit={onBulkSubmit} />);
    const button = renderer.root.findByProps({ "aria-label": "Gửi hãng 2 hồ sơ RMA đã chọn" });
    act(() => button.props.onClick());
    expect(onBulkSubmit).toHaveBeenCalledTimes(1);
    const json = JSON.stringify(renderer.toJSON());
    expect(json).toContain("Gửi hãng");
    expect(json).toContain(" (2)");
  });

  test("hides inline advanced filter button when isMobile is true (handled via floating action button)", () => {
    let renderer: any;
    act(() => {
      renderer = create(<RmaFilter {...defaultProps} isMobile={true} />);
    });

    const jsonStr = JSON.stringify(renderer.toJSON());
    expect(jsonStr).not.toContain("Bộ lọc nâng cao");
    expect(jsonStr).not.toContain("Mở bảng chọn bộ lọc");
  });

  test("declares desktop, intermediate desktop, tablet and mobile responsive layout checkpoints", () => {
    const fs = require("fs");
    const path = require("path");
    const scssPath = path.resolve(__dirname, "../../../../src/features/rma/components/RmaFilter/RmaFilter.module.scss");
    const scss = fs.readFileSync(scssPath, "utf8");

    expect(scss).toContain("@media (min-width: 1025px) and (max-width: 1279px)");
    expect(scss).toContain("@media (min-width: 1025px) and (max-width: 1120px)");
    expect(scss).toContain("@media (min-width: 769px) and (max-width: 1024px)");
    expect(scss).toContain("@media (max-width: 768px)");
    expect(scss).toContain("white-space: nowrap !important");
  });
});
