import * as React from "react";
import { create } from "react-test-renderer";
import { Dropdown } from "@fluentui/react";
import { FormTemplateCatalogPagination } from "@features/dynamicForms/components/FormTemplateCatalog/FormTemplateCatalogPagination";

describe("FormTemplateCatalogPagination", () => {
  it("offers only 10, 20, and 50 rows per page", () => {
    const onPageSizeChange = jest.fn();
    const renderer = create(React.createElement(FormTemplateCatalogPagination, {
      pageIndex: 1,
      pageSize: 10,
      totalPages: 6,
      totalItems: 55,
      onPageChange: jest.fn(),
      onPageSizeChange,
    }));

    const dropdown = renderer.root.findByType(Dropdown);
    expect(dropdown.props.selectedKey).toBe(10);
    expect(dropdown.props.options.map((option: { key: number }) => option.key))
      .toEqual([10, 20, 50]);

    dropdown.props.onChange(undefined, { key: 50 });
    expect(onPageSizeChange).toHaveBeenCalledWith(50);
    renderer.unmount();
  });
});
