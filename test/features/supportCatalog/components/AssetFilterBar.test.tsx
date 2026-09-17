import * as React from "react";
import { initializeIcons } from "@fluentui/react";
import { create, act } from "react-test-renderer";

import { AssetFilterBar } from "@features/supportCatalog/components/AssetManager/AssetFilterBar";

initializeIcons(undefined, { disableWarnings: true });

describe("AssetFilterBar", () => {
  const defaultProps = {
    isMobile: false,
    searchTerm: "",
    setSearchTerm: jest.fn(),
    selectedVendor: "all",
    setSelectedVendor: jest.fn(),
    vendorOptions: [{ value: "all", label: "Tất cả hãng" }, { value: "Cisco", label: "Cisco" }],
    selectedStatus: "all",
    setSelectedStatus: jest.fn(),
    statusOptions: [{ value: "all", label: "Tất cả trạng thái" }, { value: "Operating", label: "Đang hoạt động" }],
    startDate: "",
    setStartDate: jest.fn(),
    endDate: "",
    setEndDate: jest.fn(),
    selectedVendorSupportStatus: "all",
    setSelectedVendorSupportStatus: jest.fn(),
    STATUS_LABELS: { Operating: "Đang hoạt động" },
    onClearAll: jest.fn(),
    actionButtons: <button type="button">Thêm thiết bị mới</button>,
  };

  it("renders search box, primary dropdowns, advanced filter button and action button on desktop", () => {
    const renderer = create(<AssetFilterBar {...defaultProps} />);
    const jsonStr = JSON.stringify(renderer.toJSON());

    expect(jsonStr).toContain("Mã, tên thiết bị, S/N, P/N, vị trí...");
    expect(jsonStr).toContain("Hãng");
    expect(jsonStr).toContain("Trạng thái");
    expect(jsonStr).toContain("Bộ lọc nâng cao");
    expect(jsonStr).toContain("Thêm thiết bị mới");
  });

  it("renders mobile controls with compact filter and add button", () => {
    const renderer = create(<AssetFilterBar {...defaultProps} isMobile={true} actionButtons={<button type="button">Thêm mới</button>} />);
    const jsonStr = JSON.stringify(renderer.toJSON());

    expect(jsonStr).toContain("Mã, tên thiết bị, S/N, P/N, vị trí...");
    expect(jsonStr).toContain("Bộ lọc");
    expect(jsonStr).toContain("Thêm mới");
  });

  it("displays badge count on advanced filter button when secondary filters are active", () => {
    const renderer = create(
      <AssetFilterBar
        {...defaultProps}
        selectedVendorSupportStatus="WARNING"
        startDate="2026-01-01"
      />
    );
    const jsonStr = JSON.stringify(renderer.toJSON());

    // advancedFilterCount is 2 (support status + start date)
    expect(jsonStr).toContain("2");
    expect(jsonStr).toContain("Đang lọc theo:");
    expect(jsonStr).toContain("Cảnh báo Hãng");
    expect(jsonStr).toContain("Sắp hết hạn");
  });
});
