/** @jest-environment jsdom */
import * as React from "react";
import { act, create, ReactTestRenderer } from "react-test-renderer";
import { saveAs } from "file-saver";
import { ProjectDataParser, type IParsedProjectRecord } from "@features/supportImport/services/ProjectDataParser";
import { useProjectDataImportVM } from "@features/supportImport/viewmodels/useProjectDataImportVM";
import type { IProjectDataImportDependencies } from "@features/supportImport/models/IProjectDataImportDependencies";

jest.mock("@features/supportImport/services/ProjectDataParser", () => ({
  ProjectDataParser: {
    parse: jest.fn(),
    detectColumnMapping: jest.fn(),
    getValidationErrors: jest.fn(),
  },
}));
jest.mock("@features/supportImport/services/ProjectDeviceAuditWorkbook", () => ({
  ProjectDeviceAuditWorkbook: { create: jest.fn() },
}));
jest.mock("@features/supportImport/services/ProjectImportHeldWorkbook", () => ({
  ProjectImportHeldWorkbook: { create: jest.fn() },
}));
jest.mock("file-saver", () => ({ saveAs: jest.fn() }));

const parser = ProjectDataParser as jest.Mocked<typeof ProjectDataParser>;

const record: IParsedProjectRecord = {
  sourceRow: 2,
  projectCode: "DA-01",
  projectName: "Dự án 01",
  po: "PO-01",
  deviceName: "Thiết bị 01",
  partNumber: "PN-01",
  serialNumber: "SN-01",
  customer: "Khách hàng 01",
  startDate: "2026-01-01",
  endDate: "2026-12-31",
  supplier: "Nhà cung cấp 01",
  startDateSup: "2026-01-01",
  endDateSup: "2026-12-31",
  customerWarning: "",
  vendorWarning: "",
  snWarranty: "",
  updatedDate: "2026-09-05",
};

const emptyAudit = {
  devices: [], excelRowCount: 1, excelSerialCount: 1, sharePointDeviceCount: 0,
  existingSourceRowCount: 0, matchedDeviceCount: 0, affectedDeviceCount: 0,
  newDeviceCount: 1, sharePointOnlyDeviceCount: 0, attentionDeviceCount: 0,
  attentionIssueCount: 0, issues: [],
};

function deferred<T>(): { promise: Promise<T>; resolve(value: T): void; reject(error: unknown): void } {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => { resolve = resolvePromise; reject = rejectPromise; });
  return { promise, resolve, reject };
}

function dependencies(overrides: Partial<IProjectDataImportDependencies> = {}): IProjectDataImportDependencies {
  return {
    deviceAuditService: {
      audit: jest.fn().mockResolvedValue(emptyAudit),
      createCsv: jest.fn().mockReturnValue({ fileName: "doi-soat.csv", mimeType: "text/csv;charset=utf-8", content: "" }),
    },
    previewService: { preview: jest.fn().mockImplementation(async (records: IParsedProjectRecord[]) => records.map(source => ({
      sourceRow: source.sourceRow || 0, projectCode: source.projectCode, serialNumber: source.serialNumber,
      status: "new", details: [], messages: [],
    }))) },
    importService: { importData: jest.fn().mockResolvedValue({ importedRows: 1, failedRows: [], conflicts: [], skippedRows: 0 }) },
    historyService: { list: jest.fn(), read: jest.fn(), save: jest.fn().mockResolvedValue(undefined) },
    ...overrides,
  };
}

const Probe: React.FC<{
  deps: IProjectDataImportDependencies;
  enabled?: boolean;
  onRender(vm: ReturnType<typeof useProjectDataImportVM>): void;
}> = ({ deps, enabled, onRender }) => {
  const vm = useProjectDataImportVM({ dependencies: deps, enabled });
  React.useEffect(() => onRender(vm));
  return null;
};

function testFile(): File {
  return { name: "du-lieu-du-an.xlsx", size: 100 } as File;
}

async function renderVM(deps: IProjectDataImportDependencies, enabled = true): Promise<{
  renderer: ReactTestRenderer;
  latest(): ReturnType<typeof useProjectDataImportVM>;
  rerender(nextEnabled: boolean): void;
}> {
  let current!: ReturnType<typeof useProjectDataImportVM>;
  const onRender = (vm: ReturnType<typeof useProjectDataImportVM>): void => { current = vm; };
  let renderer!: ReactTestRenderer;
  await act(async () => { renderer = create(React.createElement(Probe, { deps, enabled, onRender })); });
  return {
    renderer,
    latest: () => current,
    rerender: (nextEnabled: boolean) => { renderer.update(React.createElement(Probe, { deps, enabled: nextEnabled, onRender })); },
  };
}

describe("useProjectDataImportVM guard behavior", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    parser.parse.mockResolvedValue([record]);
    parser.detectColumnMapping.mockResolvedValue([{ field: "projectCode", label: "Mã dự án", matchedHeader: "ProjectCode" }]);
    parser.getValidationErrors.mockReturnValue([]);
  });

  it.each([10 * 1024 * 1024 + 1, 50 * 1024 * 1024])("accepts a file of %i bytes", async (size) => {
    const hook = await renderVM(dependencies());
    await act(async () => { await hook.latest().handleFileChange({ ...testFile(), size }); });
    expect(parser.parse).toHaveBeenCalled();
    expect(hook.latest().canStartImport).toBe(true);
    expect(hook.latest().error).toBeNull();
    hook.renderer.unmount();
  });

  it("counts affected rows once across validation, audit issues and comparison errors", async () => {
    parser.parse.mockResolvedValue([record, { ...record, sourceRow: 3, serialNumber: "SN-2" }]);
    parser.getValidationErrors.mockImplementation(row => row.sourceRow === 2 ? ["Thiếu tên dự án"] : []);
    const deps = dependencies();
    (deps.deviceAuditService.audit as jest.Mock).mockResolvedValue({ ...emptyAudit, issues: [
      { code: "EXCEL_CONFLICT", sourceRows: [2, 3], message: "Dữ liệu thiết bị không thống nhất" },
      { code: "EXCEL_MISSING_REQUIRED_VALUE", sourceRows: [2, 3], message: "Thiếu dữ liệu bắt buộc" },
    ] });
    (deps.previewService.preview as jest.Mock).mockResolvedValue([
      { sourceRow: 2, projectCode: record.projectCode, serialNumber: record.serialNumber, status: "invalid", messages: ["Lỗi"], details: [] },
      { sourceRow: 3, projectCode: record.projectCode, serialNumber: "SN-2", status: "invalid", messages: ["Lỗi"], details: [] },
    ]);
    const hook = await renderVM(deps);
    await act(async () => { await hook.latest().handleFileChange(testFile()); });
    expect({ review: hook.latest().reviewRowCount, blocking: hook.latest().blockingDeviceIssueCount }).toEqual({ review: 2, blocking: 2 });
    await act(async () => { await hook.latest().startImport(); });
    expect(hook.latest().error).toBeNull();
    expect(deps.importService.importData).not.toHaveBeenCalled();
    hook.renderer.unmount();
  });

  it("does not show validation messages for description-like serials with internal whitespace", async () => {
    parser.parse.mockResolvedValue([{ ...record, serialNumber: "20 module", projectName: "" }]);
    parser.getValidationErrors.mockReturnValue(["Thiếu tên dự án"]);
    const hook = await renderVM(dependencies({ previewService: { preview: jest.fn().mockResolvedValue([]) } }));

    await act(async () => { await hook.latest().handleFileChange(testFile()); });

    expect(hook.latest().previewErrors).toEqual([]);
    expect(hook.latest().comparisonRows).toEqual([]);
    expect(hook.latest().reviewRowCount).toBe(0);
    expect(hook.latest().statusMessage).toContain("0 dòng có lỗi");
    hook.renderer.unmount();
  });

  it("keeps the import result and reports the specific history failure without re-importing", async () => {
    const deps = dependencies();
    (deps.historyService.save as jest.Mock).mockRejectedValue(new Error("Dữ liệu chi tiết lịch sử vượt giới hạn 10 MB."));
    const hook = await renderVM(deps);
    await act(async () => { await hook.latest().handleFileChange(testFile()); });
    await act(async () => { await hook.latest().startImport(); });
    expect(hook.latest().result?.importedRows).toBe(1);
    expect(hook.latest().historyWarning).toContain("vượt giới hạn 10 MB");
    expect(hook.latest().historyWarning).toContain("Kết quả nhập ở trên không thay đổi");
    expect(deps.importService.importData).toHaveBeenCalledTimes(1);
    hook.renderer.unmount();
  });

  it("rejects files above 50 MB before parsing and allows selecting a valid file afterwards", async () => {
    const deps = dependencies();
    const hook = await renderVM(deps);
    await act(async () => { await hook.latest().handleFileChange({ ...testFile(), size: 50 * 1024 * 1024 + 1 }); });
    expect(parser.parse).not.toHaveBeenCalled();
    expect(deps.deviceAuditService.audit).not.toHaveBeenCalled();
    expect(hook.latest().canStartImport).toBe(false);
    expect(hook.latest().error).toContain("50 MB");
    await act(async () => { await hook.latest().handleFileChange(testFile()); });
    expect(hook.latest().canStartImport).toBe(true);
    hook.renderer.unmount();
  });

  it("keeps import and history writes blocked when comparison preview fails", async () => {
    const importData = jest.fn();
    const save = jest.fn();
    const deps = dependencies({
      previewService: { preview: jest.fn().mockRejectedValue(new Error("Không thể tạo bản xem trước")) },
      importService: { importData },
      historyService: { list: jest.fn(), read: jest.fn(), save },
    });
    const hook = await renderVM(deps);

    await act(async () => { await hook.latest().handleFileChange(testFile()); });
    expect(hook.latest().isReady).toBe(false);
    expect(hook.latest().canStartImport).toBe(false);
    expect(hook.latest().error).toContain("Không thể tạo bản xem trước");
    await act(async () => { await hook.latest().startImport(); });
    expect(importData).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    hook.renderer.unmount();
  });

  it("coalesces duplicate startImport calls into one import and one snapshot save", async () => {
    const pendingImport = deferred<any>();
    const importData = jest.fn().mockReturnValue(pendingImport.promise);
    const save = jest.fn().mockResolvedValue(undefined);
    const deps = dependencies({ importService: { importData }, historyService: { list: jest.fn(), read: jest.fn(), save } });
    const hook = await renderVM(deps);
    await act(async () => { await hook.latest().handleFileChange(testFile()); });

    let first!: Promise<void>;
    let second!: Promise<void>;
    act(() => {
      first = hook.latest().startImport();
      second = hook.latest().startImport();
    });
    expect(importData).toHaveBeenCalledTimes(1);
    pendingImport.resolve({ importedRows: 1, failedRows: [], conflicts: [], skippedRows: 0 });
    await act(async () => { await Promise.all([first, second]); });
    expect(save).toHaveBeenCalledTimes(1);
    hook.renderer.unmount();
  });

  it("does not replace global console handlers or automatically download a debug log", async () => {
    const pendingImport = deferred<any>();
    const deps = dependencies({
      importService: { importData: jest.fn().mockReturnValue(pendingImport.promise) },
    });
    const hook = await renderVM(deps);
    await act(async () => { await hook.latest().handleFileChange(testFile()); });
    const originalConsoleInfo = console.info;
    const originalConsoleError = console.error;

    let importPromise!: Promise<void>;
    act(() => { importPromise = hook.latest().startImport(); });

    expect(console.info).toBe(originalConsoleInfo);
    expect(console.error).toBe(originalConsoleError);
    pendingImport.resolve({ importedRows: 1, failedRows: [], conflicts: [], skippedRows: 0 });
    await act(async () => { await importPromise; });
    expect(saveAs).not.toHaveBeenCalled();
    hook.renderer.unmount();
  });

  it("blocks import and history writes after permission is revoked", async () => {
    const importData = jest.fn();
    const save = jest.fn();
    const deps = dependencies({ importService: { importData }, historyService: { list: jest.fn(), read: jest.fn(), save } });
    const hook = await renderVM(deps);
    await act(async () => { await hook.latest().handleFileChange(testFile()); });
    expect(hook.latest().canStartImport).toBe(true);

    act(() => hook.rerender(false));
    expect(hook.latest().canStartImport).toBe(false);
    await act(async () => { await hook.latest().startImport(); });
    expect(importData).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    hook.renderer.unmount();
  });

  it("permanently invalidates a pending preview when permission is revoked then restored", async () => {
    const pendingPreview = deferred<any>();
    const preview = jest.fn().mockReturnValue(pendingPreview.promise);
    const importData = jest.fn();
    const save = jest.fn();
    const deps = dependencies({ previewService: { preview }, importService: { importData }, historyService: { list: jest.fn(), read: jest.fn(), save } });
    const hook = await renderVM(deps);

    let pending!: Promise<void>;
    await act(async () => {
      pending = hook.latest().handleFileChange(testFile());
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(preview).toHaveBeenCalledTimes(1);
    act(() => hook.rerender(false));
    act(() => hook.rerender(true));
    pendingPreview.resolve([]);
    await act(async () => { await pending; });

    expect(hook.latest().isReady).toBe(false);
    expect(hook.latest().canStartImport).toBe(false);
    await act(async () => { await hook.latest().startImport(); });
    expect(importData).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    hook.renderer.unmount();
  });

  it("consumes a successful preflight after one import, including stale captured callbacks", async () => {
    const importData = jest.fn().mockResolvedValue({ importedRows: 1, failedRows: [], conflicts: [], skippedRows: 0 });
    const save = jest.fn().mockResolvedValue(undefined);
    const deps = dependencies({ importService: { importData }, historyService: { list: jest.fn(), read: jest.fn(), save } });
    const hook = await renderVM(deps);
    await act(async () => { await hook.latest().handleFileChange(testFile()); });
    const capturedStartImport = hook.latest().startImport;

    await act(async () => { await capturedStartImport(); });
    expect(importData).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(hook.latest().isReady).toBe(false);
    expect(hook.latest().canStartImport).toBe(false);

    await act(async () => {
      await capturedStartImport();
      await hook.latest().startImport();
    });
    expect(importData).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledTimes(1);
    hook.renderer.unmount();
  });

  it("discards a pending preview result after unmount", async () => {
    const pendingPreview = deferred<any>();
    const preview = jest.fn().mockReturnValue(pendingPreview.promise);
    const importData = jest.fn();
    const save = jest.fn();
    const deps = dependencies({ previewService: { preview }, importService: { importData }, historyService: { list: jest.fn(), read: jest.fn(), save } });
    const hook = await renderVM(deps);

    let pending!: Promise<void>;
    await act(async () => {
      pending = hook.latest().handleFileChange(testFile());
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(preview).toHaveBeenCalledTimes(1);
    act(() => hook.renderer.unmount());
    pendingPreview.resolve([]);
    await act(async () => { await pending; });
    expect(importData).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });
});
