/** @jest-environment jsdom */
import * as React from "react";
import { Dropdown } from "@fluentui/react";
import { act, create, ReactTestRenderer } from "react-test-renderer";
import { ProjectImportComparisonTable } from "@features/supportImport/components/ProjectImportComparisonTable";
import type { IProjectImportComparisonRow } from "@features/supportImport/models/IProjectImportComparison";

jest.mock("@core/hooks", () => ({
  useIsMobile: (breakpoint = 768) => window.innerWidth <= breakpoint,
  useResetScroll: () => undefined,
}));
jest.mock("@core/ui/Modal", () => ({
  Modal: ({ isOpen, title, children, onClose, size }: any) => isOpen ? React.createElement("modal-shell", { title, onClose, size }, children) : null,
}));
jest.mock("@core/ui/table/DataTable", () => ({
  __esModule: true,
  default: (props: any) => React.createElement("data-table", props),
}));
jest.mock("@core/ui/pagination", () => {
  const actual = jest.requireActual("@core/ui/pagination");
  return { ...actual, PaginationControls: (props: any) => React.createElement("pagination-controls", props) };
});

const rows: IProjectImportComparisonRow[] = [
  {
    id: "1",
    sourceRow: 2,
    projectCode: "DA-01",
    serialNumber: "SN-01",
    deviceName: "Thiết bị A",
    updatedDate: "2026-09-05",
    status: "conflict",
    messages: ["Tên thiết bị khác dữ liệu hiện tại"],
    details: [
      { field: "projectName", label: "Tên dự án", previous: "Dự án 1", incoming: "Dự án 1", changed: false },
      { field: "deviceName", label: "Tên thiết bị", previous: "", incoming: "Thiết bị A", changed: true },
    ],
  },
  {
    id: "2",
    sourceRow: 3,
    projectCode: "DA-02",
    serialNumber: "SN-02",
    deviceName: "Thiết bị B",
    updatedDate: "",
    status: "new",
    messages: [],
    details: [
      { field: "serialNumber", label: "Số serial", previous: undefined, incoming: "SN-02", changed: true },
    ],
  },
];

function setWidth(width: number): void { Object.defineProperty(window, "innerWidth", { configurable: true, value: width }); }
function dropdownByLabel(renderer: ReactTestRenderer, ariaLabel: string): any { return renderer.root.findAllByType(Dropdown).find(dropdown => dropdown.props.ariaLabel === ariaLabel); }

describe("ProjectImportComparisonTable", () => {
  it.each([390, 900, 1280])("shows eligibility independently of comparison status at %ipx", width => {
    setWidth(width);
    let renderer!: ReactTestRenderer;
    act(() => { renderer = create(<ProjectImportComparisonTable rows={rows} heldRows={[{ sourceRow: 3, message: "Dự án có lỗi ở dòng khác." }]} />); });
    let statusRenderer: ReactTestRenderer | undefined;
    if (width > 768) {
      const statusColumn = renderer.root.findByType("data-table" as any).props.columns.find((column: any) => column.id === "status");
      act(() => { statusRenderer = create(<>{statusColumn.render(rows[0])}{statusColumn.render(rows[1])}</>); });
    }
    const content = JSON.stringify((statusRenderer || renderer).toJSON());
    expect(content).toContain("Đủ điều kiện nhập");
    expect(content).toContain("Tạm giữ");
    expect(content).toContain("Dữ liệu mới");
    act(() => { renderer.unmount(); statusRenderer?.unmount(); });
  });

  it("shows the held project reason in row details", async () => {
    setWidth(390);
    let renderer!: ReactTestRenderer;
    act(() => { renderer = create(<ProjectImportComparisonTable rows={rows} heldRows={[{ sourceRow: 3, message: "Dự án có lỗi ở dòng khác." }]} />); });
    const buttons = renderer.root.findAllByType("button").filter(button => button.props["aria-label"] === "Xem chi tiết");
    await act(async () => { await buttons[1].props.onClick({ preventDefault: jest.fn(), stopPropagation: jest.fn() }); });
    expect(renderer.root.findByType("modal-shell" as any)).toBeDefined();
    expect(JSON.stringify(renderer.toJSON())).toContain("Dự án có lỗi ở dòng khác.");
    act(() => { renderer.unmount(); });
  });

  it("uses stacked cards and full-width controls at 390px, then filters with VM keys", async () => {
    setWidth(390);
    let renderer!: ReactTestRenderer;
    act(() => { renderer = create(<ProjectImportComparisonTable rows={rows} />); });
    expect(renderer.root.findAllByType("article")).toHaveLength(2);
    expect(renderer.root.findAllByType("data-table" as any)).toHaveLength(0);
    expect(renderer.root.findByProps({ role: "note" }).children.join("")).toContain("Có 1 dòng chưa có ngày cập nhật nguồn. Trường này không bắt buộc");

    act(() => dropdownByLabel(renderer, "Lọc theo dự án").props.onChange(undefined, { key: "DA-01" }));
    expect(renderer.root.findAllByType("article")).toHaveLength(1);
    act(() => dropdownByLabel(renderer, "Lọc theo ngày nguồn").props.onChange(undefined, { key: "2026-09-05" }));
    expect(JSON.stringify(renderer.toJSON())).toContain("5/9/2026");
  });

  it("uses ADM-style Fluent dropdowns for all comparison filters", () => {
    setWidth(1280);
    let renderer!: ReactTestRenderer;
    act(() => { renderer = create(<ProjectImportComparisonTable rows={rows} />); });

    ["Lọc theo kết quả", "Lọc theo dự án", "Lọc theo ngày nguồn"].forEach(ariaLabel => {
      const dropdown = dropdownByLabel(renderer, ariaLabel);
      expect(dropdown).toBeDefined();
      expect(dropdown.props.calloutProps).toEqual({ calloutMaxHeight: 260 });
    });
    expect(dropdownByLabel(renderer, "Lọc theo dự án").props.options).toEqual(expect.arrayContaining([
      { key: "DA-01", text: "DA-01" },
      { key: "DA-02", text: "DA-02" },
    ]));
    expect(dropdownByLabel(renderer, "Lọc theo ngày nguồn").props.options).toEqual(expect.arrayContaining([
      { key: "2026-09-05", text: "5/9/2026" },
      { key: "missing", text: "Chưa có ngày" },
    ]));
    act(() => { renderer.unmount(); });
  });

  it("uses the compact identity table at 900px and desktop table at 1280px", async () => {
    setWidth(900);
    let tablet!: ReactTestRenderer;
    act(() => { tablet = create(<ProjectImportComparisonTable rows={rows} />); });
    const tabletTable = tablet.root.findByType("data-table" as any);
    expect(tabletTable.props.compact).toBe(true);
    expect(tabletTable.props.columns.map((column: any) => column.id)).toContain("identity");

    setWidth(1280);
    let desktop!: ReactTestRenderer;
    act(() => { desktop = create(<ProjectImportComparisonTable rows={rows} />); });
    const desktopTable = desktop.root.findByType("data-table" as any);
    expect(desktopTable.props.scrollMode).toBe("page");
    expect(desktopTable.props.columns.map((column: any) => column.id)).toEqual(["project", "serial", "name", "date", "status", "action"]);
  });

  it("opens details and distinguishes missing previous data from an empty value", async () => {
    setWidth(390);
    let renderer!: ReactTestRenderer;
    act(() => { renderer = create(<ProjectImportComparisonTable rows={rows} />); });
    const buttons = renderer.root.findAllByType("button").filter(button => button.props["aria-label"] === "Xem chi tiết");
    await act(async () => { await buttons[0].props.onClick({ preventDefault: jest.fn(), stopPropagation: jest.fn() }); });
    const modalShell = renderer.root.findByType("modal-shell" as any);
    expect(modalShell.props.size).toBe("xlarge");
    expect(JSON.stringify(renderer.toJSON())).toContain("Trống");
    expect(JSON.stringify(renderer.toJSON())).toContain("Thông tin dự án");
    expect(JSON.stringify(renderer.toJSON())).toContain("Thông tin thiết bị");
    expect(JSON.stringify(renderer.toJSON())).toContain("Khớp dữ liệu");
    expect(JSON.stringify(renderer.toJSON())).toContain("Bổ sung");

    act(() => modalShell.props.onClose());
    await act(async () => { await buttons[1].props.onClick({ preventDefault: jest.fn(), stopPropagation: jest.fn() }); });
    expect(JSON.stringify(renderer.toJSON())).toContain("Chưa có dữ liệu đối chiếu");
  });

  it("renders heldReason with whiteSpace pre-line so multi-line cause text is visible as separate lines", async () => {
    setWidth(390);
    const multiLineMessage = "Dòng đang xem chưa phát hiện lỗi chặn nhập.\nToàn bộ dự án PROJ-X đang tạm giữ vì 2 dòng khác cần xử lý (dòng 10, 11).\n\nMột số lỗi cần xử lý:\n\n1. cột \"Part Number\" (Mã linh kiện) của serial SN-ABC có các giá trị khác nhau trong Excel.";
    let renderer!: ReactTestRenderer;
    act(() => { renderer = create(<ProjectImportComparisonTable rows={rows} heldRows={[{ sourceRow: 3, message: multiLineMessage }]} />); });
    const buttons = renderer.root.findAllByType("button").filter(button => button.props["aria-label"] === "Xem chi tiết");
    await act(async () => { await buttons[1].props.onClick({ preventDefault: jest.fn(), stopPropagation: jest.fn() }); });
    // The heldReason div must carry whiteSpace: "pre-line" for newlines to render
    const json = JSON.stringify(renderer.toJSON());
    expect(json).toContain("pre-line");
    expect(json).toContain("Một số lỗi cần xử lý");
    act(() => { renderer.unmount(); });
  });
});
