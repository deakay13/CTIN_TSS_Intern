import * as React from "react";
import { create } from "react-test-renderer";
import { PaginationControls } from "@core/ui/pagination";
import { FormTemplateCatalog } from "@features/dynamicForms/components/FormTemplateCatalog/FormTemplateCatalog";
import type { IFormTemplateVersion } from "@features/dynamicForms/models/formTemplate";
import { readFileSync } from "fs";
import { join } from "path";

const TEMPLATE: IFormTemplateVersion = {
  templateCode: "CLOSE-DEFAULT",
  name: "Đóng yêu cầu mặc định",
  action: "Close",
  scope: { type: "Default" },
  priority: 100,
  version: 1,
  status: "Published",
};

describe("FormTemplateCatalog core pagination", () => {
  it("uses the shared core controls with the FRM page sizes", () => {
    const onPageSizeChange = jest.fn();
    const renderer = create(React.createElement(FormTemplateCatalog, {
      templates: [TEMPLATE],
      search: "",
      pageIndex: 1,
      pageSize: 10,
      totalPages: 1,
      totalItems: 1,
      onPageChange: jest.fn(),
      onPageSizeChange,
      onSearch: jest.fn(),
      onOpen: jest.fn(),
      onAdd: jest.fn(),
      onEmailTemplates: jest.fn(),
    }));

    const pagination = renderer.root.findByType(PaginationControls);
    expect(pagination.props.currentPage).toBe(1);
    expect(pagination.props.totalItems).toBe(1);
    expect(pagination.props.pageSizeOptions).toEqual([10, 20, 50]);
    expect(pagination.props.unit).toBe("biểu mẫu");
    renderer.unmount();
  });

  it("lets the core footer consume remaining card height when fewer than ten rows exist", () => {
    const stylesheet = readFileSync(join(
      process.cwd(),
      "src/features/dynamicForms/components/FormTemplateCatalog/FormTemplateCatalog.module.scss",
    ), "utf8");

    expect(stylesheet).toMatch(/\.catalogPage\s*\{[\s\S]*?min-height:\s*calc\(100vh - 220px\);/);
    expect(stylesheet).toMatch(/\.catalogCard\s*\{[\s\S]*?flex:\s*1 1 auto;/);
    expect(stylesheet).not.toMatch(/position:\s*(?:sticky|fixed);/);
  });
});
