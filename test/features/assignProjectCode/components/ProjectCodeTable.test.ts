import * as React from "react";
import { create } from "react-test-renderer";
import { ProjectCodeTable } from "../../../../src/features/assignProjectCode/components/ProjectCodeTable";
import type { IMergedProjectItem } from "../../../../src/features/assignProjectCode/models/IMergedProjectItem";

const mockDataTable = jest.fn((_: unknown) => null);

jest.mock("@core/ui/table/DataTable", () => ({
  __esModule: true,
  default: (props: unknown) => mockDataTable(props),
}));

type IDataTableProps = {
  columns: Array<{ width?: string }>;
};

const createMockItem = (
  overrides: Partial<IMergedProjectItem> = {},
): IMergedProjectItem => ({
  id: 1,
  title: "PRJ-2026-001",
  code: "CTIN-001",
  status: "Draft",
  bu: "BU1",
  projectId: "PRJ-001",
  projectName: "Du an A",
  investor: "EVN",
  ...overrides,
});

const renderProjectCodeTable = (
  overrides: Partial<React.ComponentProps<typeof ProjectCodeTable>> = {},
): IDataTableProps => {
  mockDataTable.mockClear();

  const renderer = create(
    React.createElement(ProjectCodeTable, {
      items: [createMockItem()],
      onEdit: jest.fn(),
      onDelete: jest.fn(),
      ...overrides,
    }),
  );

  const lastCall = mockDataTable.mock.calls[mockDataTable.mock.calls.length - 1];
  const dataTableProps = (lastCall && lastCall[0]) as IDataTableProps;

  renderer.unmount();

  return dataTableProps;
};

const hasSelectionColumn = (columns: Array<{ width?: string }>): boolean =>
  columns.some((column) => column.width === "48px");

describe("ProjectCodeTable", () => {
  // Kiểm tra cột chọn dòng bị ẩn khi tính năng selection chưa được bật.
  it("does not render selection column when selection is disabled", () => {
    const props = renderProjectCodeTable();

    expect(hasSelectionColumn(props.columns)).toBe(false);
  });

  // Xác minh cột chọn dòng vẫn bị ẩn nếu trang hiện tại không có item được phép xóa.
  it("does not render selection column when current page has no deletable items", () => {
    const props = renderProjectCodeTable({
      onSelectionChange: jest.fn(),
      canDeleteItem: () => false,
    });

    expect(hasSelectionColumn(props.columns)).toBe(false);
  });

  // Kiểm tra cột chọn dòng xuất hiện khi có ít nhất một item có thể xóa.
  it("renders selection column when current page has at least one deletable item", () => {
    const props = renderProjectCodeTable({
      onSelectionChange: jest.fn(),
      canDeleteItem: () => true,
    });

    expect(hasSelectionColumn(props.columns)).toBe(true);
  });
});
