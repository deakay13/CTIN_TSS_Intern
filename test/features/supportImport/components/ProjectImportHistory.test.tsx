/** @jest-environment jsdom */
import * as React from "react";
import { act, create, ReactTestRenderer } from "react-test-renderer";
import { ProjectImportHistory } from "@features/supportImport/components/ProjectImportHistory";
import type { IProjectImportHistoryService } from "@features/supportImport/models/IProjectImportHistory";

jest.mock("@core/hooks", () => ({ useIsMobile: (breakpoint = 768) => window.innerWidth <= breakpoint, useResetScroll: () => undefined }));
jest.mock("@core/ui/table/DataTable", () => ({ __esModule: true, default: (props: any) => React.createElement("data-table", props) }));
jest.mock("@core/ui/pagination", () => {
  const actual = jest.requireActual("@core/ui/pagination");
  return { ...actual, PaginationControls: (props: any) => React.createElement("pagination-controls", props) };
});
jest.mock("@core/ui/Modal", () => ({ Modal: ({ isOpen, children }: any) => isOpen ? React.createElement("modal-shell", null, children) : null }));

const entries = [
  { id: 1, code: "L1", fileName: "cu.xlsx", importedAt: "2026-09-01T08:00:00Z", importedByName: "Nguyễn An", importedByEmail: "a@example.com", totalRows: 2, newRows: 1, skippedRows: 1, failedRows: 0, conflictRows: 0, status: "Completed" as const, hasSnapshot: true },
  { id: 2, code: "L2", fileName: "moi.xlsx", importedAt: "2026-09-05T08:00:00Z", importedByName: "Trần Bình", importedByEmail: "b@example.com", totalRows: 2, newRows: 0, skippedRows: 1, failedRows: 1, conflictRows: 1, status: "PartiallyFailed" as const, hasSnapshot: true },
  { id: 3, code: "L0", fileName: "cu-khong-chi-tiet.xlsx", importedAt: "2026-08-01T08:00:00Z", importedByName: "", importedByEmail: "", totalRows: 1, newRows: 1, skippedRows: 0, failedRows: 0, conflictRows: 0, status: "Completed" as const, hasSnapshot: false },
];

function setWidth(width: number): void { Object.defineProperty(window, "innerWidth", { configurable: true, value: width }); }
async function flush(): Promise<void> { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); }

describe("ProjectImportHistory", () => {
  it("renders mobile cards and the legacy-snapshot notice", async () => {
    setWidth(390);
    const service: IProjectImportHistoryService = { list: jest.fn().mockResolvedValue({ items: entries }), read: jest.fn(), save: jest.fn() };
    let renderer!: ReactTestRenderer;
    await act(async () => { renderer = create(<ProjectImportHistory service={service} />); });
    await flush();
    expect(renderer.root.findAllByType("article")).toHaveLength(3);
    expect(JSON.stringify(renderer.toJSON())).toContain("chỉ lưu thống kê");
  });

  it("uses compact and desktop tables at 900px and 1280px", async () => {
    const service: IProjectImportHistoryService = { list: jest.fn().mockResolvedValue({ items: entries }), read: jest.fn(), save: jest.fn() };
    setWidth(900);
    let tablet!: ReactTestRenderer;
    await act(async () => { tablet = create(<ProjectImportHistory service={service} />); });
    expect(tablet.root.findByType("data-table" as any).props.compact).toBe(true);
    setWidth(1280);
    let desktop!: ReactTestRenderer;
    await act(async () => { desktop = create(<ProjectImportHistory service={service} />); });
    const table = desktop.root.findByType("data-table" as any);
    expect(table.props.scrollMode).toBe("page");
    expect(table.props.columns.map((column: any) => column.id)).toEqual(["file", "time", "user", "stats", "status"]);
  });

  it("colors status badges, hides zero-value stat chips and tags legacy rows in desktop columns", async () => {
    setWidth(1280);
    const failedEntry = { id: 4, code: "L3", fileName: "loi.xlsx", importedAt: "2026-09-06T08:00:00Z", importedByName: "Lê Chi", importedByEmail: "c@example.com", totalRows: 4, newRows: 0, skippedRows: 0, failedRows: 4, conflictRows: 0, status: "Failed" as const, hasSnapshot: true };
    const service: IProjectImportHistoryService = { list: jest.fn().mockResolvedValue({ items: [...entries, failedEntry] }), read: jest.fn(), save: jest.fn() };
    let renderer!: ReactTestRenderer;
    await act(async () => { renderer = create(<ProjectImportHistory service={service} />); });
    await flush();
    const columns = renderer.root.findByType("data-table" as any).props.columns;
    const statusColumn = columns.find((column: any) => column.id === "status");
    const statsColumn = columns.find((column: any) => column.id === "stats");
    const fileColumn = columns.find((column: any) => column.id === "file");
    const renderCell = (node: React.ReactNode): string => JSON.stringify(create(<>{node}</>).toJSON());

    expect(renderCell(statusColumn.render(entries[0]))).toContain("statusCompleted");
    expect(renderCell(statusColumn.render(entries[1]))).toContain("statusPartiallyFailed");
    expect(renderCell(statusColumn.render(failedEntry))).toContain("statusFailed");

    const completedStats = renderCell(statsColumn.render(entries[0]));
    expect(completedStats).toContain("statChipNew");
    expect(completedStats).not.toContain("statChipDanger");
    expect(completedStats).not.toContain("statChipWarning");

    const partialStats = renderCell(statsColumn.render(entries[1]));
    expect(partialStats).toContain("statChipDanger");
    expect(partialStats).toContain("statChipWarning");
    expect(partialStats).not.toContain("statChipNew");

    expect(renderCell(fileColumn.render(entries[0]))).not.toContain("Chỉ có thống kê");
    expect(renderCell(fileColumn.render(entries[2]))).toContain("Chỉ có thống kê");
  });

  it("tags legacy rows in the tablet identity column", async () => {
    setWidth(900);
    const service: IProjectImportHistoryService = { list: jest.fn().mockResolvedValue({ items: entries }), read: jest.fn(), save: jest.fn() };
    let renderer!: ReactTestRenderer;
    await act(async () => { renderer = create(<ProjectImportHistory service={service} />); });
    await flush();
    const columns = renderer.root.findByType("data-table" as any).props.columns;
    const identityColumn = columns.find((column: any) => column.id === "identity");
    const renderCell = (node: React.ReactNode): string => JSON.stringify(create(<>{node}</>).toJSON());

    expect(renderCell(identityColumn.render(entries[0]))).not.toContain("Chỉ có thống kê");
    expect(renderCell(identityColumn.render(entries[2]))).toContain("Chỉ có thống kê");
  });

  it("paginates already-loaded desktop rows without extra service calls", async () => {
    setWidth(1280);
    const many = Array.from({ length: 25 }, (_, index) => ({ ...entries[0], id: index + 1, fileName: `f${index + 1}.xlsx`, code: `L${index + 1}` }));
    const list = jest.fn().mockResolvedValue({ items: many });
    const service: IProjectImportHistoryService = { list, read: jest.fn(), save: jest.fn() };
    let renderer!: ReactTestRenderer;
    await act(async () => { renderer = create(<ProjectImportHistory service={service} />); });
    await flush();

    expect(renderer.root.findByType("data-table" as any).props.items).toHaveLength(10);
    const pagination = renderer.root.findByType("pagination-controls" as any);
    expect(pagination.props.canPrevious).toBe(false);
    expect(pagination.props.canNext).toBe(true);

    await act(async () => { pagination.props.onNext(); await Promise.resolve(); });
    expect(renderer.root.findByType("data-table" as any).props.items).toHaveLength(10);
    expect(list).toHaveBeenCalledTimes(1);

    await act(async () => { renderer.root.findByType("pagination-controls" as any).props.onNext(); await Promise.resolve(); });
    expect(renderer.root.findByType("data-table" as any).props.items).toHaveLength(5);
    expect(renderer.root.findByType("pagination-controls" as any).props.canNext).toBe(false);
    expect(list).toHaveBeenCalledTimes(1);
  });

  it("fetches the next server page only once the user pages past what is loaded", async () => {
    setWidth(1280);
    const firstPage = Array.from({ length: 10 }, (_, index) => ({ ...entries[0], id: index + 1, fileName: `f${index + 1}.xlsx`, code: `L${index + 1}` }));
    const secondPage = Array.from({ length: 5 }, (_, index) => ({ ...entries[0], id: index + 11, fileName: `f${index + 11}.xlsx`, code: `L${index + 11}` }));
    const list = jest.fn()
      .mockResolvedValueOnce({ items: firstPage, nextLink: "cursor-2" })
      .mockResolvedValueOnce({ items: secondPage });
    const service: IProjectImportHistoryService = { list, read: jest.fn(), save: jest.fn() };
    let renderer!: ReactTestRenderer;
    await act(async () => { renderer = create(<ProjectImportHistory service={service} />); });
    await flush();

    expect(renderer.root.findByType("data-table" as any).props.items).toHaveLength(10);
    expect(renderer.root.findByType("pagination-controls" as any).props.canNext).toBe(true);

    await act(async () => {
      renderer.root.findByType("pagination-controls" as any).props.onNext();
      await flush();
    });

    expect(list).toHaveBeenCalledTimes(2);
    expect(list.mock.calls[1][0]).toBe("cursor-2");
    expect(renderer.root.findByType("data-table" as any).props.items).toHaveLength(5);
    expect(renderer.root.findByType("pagination-controls" as any).props.canNext).toBe(false);
  });

  it("shows retryable loading failure", async () => {
    setWidth(1280);
    const service: IProjectImportHistoryService = { list: jest.fn().mockRejectedValue(new Error("Không tải được lịch sử")), read: jest.fn(), save: jest.fn() };
    let renderer!: ReactTestRenderer;
    await act(async () => { renderer = create(<ProjectImportHistory service={service} />); });
    expect(JSON.stringify(renderer.toJSON())).toContain("Không tải được lịch sử");
    expect(renderer.root.findByProps({ role: "alert" })).toBeDefined();
  });
});
