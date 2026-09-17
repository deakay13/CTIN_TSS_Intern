import * as React from "react";
import { initializeIcons } from "@fluentui/react";
import { create } from "react-test-renderer";
import * as fs from "fs";
import * as path from "path";

import { CategoryFilterBar } from "@features/supportCatalog/components/CategoryManager/CategoryFilterBar";

initializeIcons(undefined, { disableWarnings: true });

describe("CategoryFilterBar", () => {
  const defaultProps = {
    isMobile: false,
    searchTerm: "",
    setSearchTerm: jest.fn(),
    selectedRegion: "",
    setSelectedRegion: jest.fn(),
    regionOptions: [{ value: "MB", label: "Miền Bắc" }],
    selectedServiceGroup: "",
    setSelectedServiceGroup: jest.fn(),
    serviceGroupOptions: [{ value: "FTTH", label: "FTTH" }],
    selectedStatus: "all",
    setSelectedStatus: jest.fn(),
    statusOptions: [{ value: "all", label: "Tất cả trạng thái" }],
    actionButtons: <button type="button">Thêm khách hàng mới</button>,
  };

  it("renders search box, dropdown fields and action buttons", () => {
    const renderer = create(<CategoryFilterBar {...defaultProps} />);
    const jsonStr = JSON.stringify(renderer.toJSON());

    expect(jsonStr).toContain("Mã, tên, SĐT, email khách hàng...");
    expect(jsonStr).toContain("Khu vực");
    expect(jsonStr).toContain("Nhóm dịch vụ");
    expect(jsonStr).toContain("Trạng thái");
    expect(jsonStr).toContain("Thêm khách hàng mới");
  });

  it("declares desktop, intermediate desktop, tablet and mobile responsive layout checkpoints in CatalogFilterToolbar", () => {
    const scssPath = path.resolve(
      __dirname,
      "../../../../src/features/supportCatalog/styles/CatalogFilterToolbar.module.scss"
    );
    const scss = fs.readFileSync(scssPath, "utf8");

    expect(scss).toContain("@media (min-width: 1025px) and (max-width: 1279px)");
    expect(scss).toContain("@media (min-width: 769px) and (max-width: 1024px)");
    expect(scss).toContain("@media (max-width: 768px)");
    expect(scss).toContain(".actionButtonsWrapper");
  });
});
