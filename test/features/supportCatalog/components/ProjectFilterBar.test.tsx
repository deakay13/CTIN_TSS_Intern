import * as React from "react";
import { initializeIcons } from "@fluentui/react";
import { create } from "react-test-renderer";
import * as fs from "fs";
import * as path from "path";

import { ProjectFilterBar } from "@features/supportCatalog/components/ProjectManager/ProjectFilterBar";

initializeIcons(undefined, { disableWarnings: true });

describe("ProjectFilterBar", () => {
  const defaultProps = {
    isMobile: false,
    searchTerm: "",
    setSearchTerm: jest.fn(),
    selectedRegion: "",
    setSelectedRegion: jest.fn(),
    regionOptions: [{ value: "", label: "Tất cả khu vực" }],
    selectedStatus: "all",
    setSelectedStatus: jest.fn(),
    statusOptions: [
      { value: "all", label: "Tất cả trạng thái" },
      { value: "active", label: "Đang hoạt động" },
      { value: "expired", label: "Hết hạn" },
    ],
    startDate: "2026-01-01",
    setStartDate: jest.fn(),
    endDate: "2026-12-31",
    setEndDate: jest.fn(),
    actionButtons: <button type="button">Thêm dự án mới</button>,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders search box, status dropdown, date fields, and action buttons in structured 2-tier layout", () => {
    const renderer = create(<ProjectFilterBar {...defaultProps} />);
    const jsonStr = JSON.stringify(renderer.toJSON());

    expect(jsonStr).toContain("Mã dự án, tên, thiết bị, PO...");
    expect(jsonStr).toContain("Trạng thái");
    expect(jsonStr).toContain("Từ ngày");
    expect(jsonStr).toContain("Đến ngày");
    expect(jsonStr).toContain("Thêm dự án mới");
  });

  it("renders correctly in read-only mode without actionButtons", () => {
    const renderer = create(<ProjectFilterBar {...defaultProps} actionButtons={undefined} />);
    const jsonStr = JSON.stringify(renderer.toJSON());

    expect(jsonStr).toContain("Mã dự án, tên, thiết bị, PO...");
    expect(jsonStr).toContain("Trạng thái");
    expect(jsonStr).not.toContain("Thêm dự án mới");
  });

  it("declares desktop, intermediate desktop, tablet, and mobile responsive layout checkpoints in CatalogFilterToolbar", () => {
    const scssPath = path.resolve(
      __dirname,
      "../../../../src/features/supportCatalog/styles/CatalogFilterToolbar.module.scss"
    );
    const scss = fs.readFileSync(scssPath, "utf8");

    expect(scss).toContain(".topRow");
    expect(scss).toContain(".filterRow");
    expect(scss).toContain("@media (min-width: 1280px)");
    expect(scss).toContain("@media (min-width: 1025px) and (max-width: 1279px)");
    expect(scss).toContain("@media (min-width: 769px) and (max-width: 1024px)");
    expect(scss).toContain("@media (max-width: 768px)");
    expect(scss).toContain(".actionButtonsWrapper");
  });
});
