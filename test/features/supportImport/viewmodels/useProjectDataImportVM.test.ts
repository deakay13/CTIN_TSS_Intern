import * as React from "react";
import { act, create } from "react-test-renderer";
import * as ExcelJS from "exceljs";

import { useProjectDataImportVM } from "@features/supportImport/viewmodels/useProjectDataImportVM";
import { ProjectDeviceAuditRepository } from "@features/supportImport/repositories/ProjectDeviceAuditRepository";
import { ProjectDeviceAuditService } from "@features/supportImport/services/ProjectDeviceAuditService";
import { ProjectDataImportService } from "@features/supportImport/services/ProjectDataImportService";
import { ImportBatchLogRepository } from "@features/supportImport/repositories/ImportBatchLogRepository";
import { ProjectImportHistoryService } from "@features/supportImport/services/ProjectImportHistoryService";
import { buildProjectImportPreview } from "@features/supportImport/services/ProjectImportComparison";

async function createWorkbookFile(): Promise<File> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Tổng hợp");
  sheet.addRow(["ProjectCode", "ProjectName", "DeviceName", "PartNumbet", "SerialNumber", "Customer", "Supplier", "StartDate", "EndDate", "CustomerWarning", "VendorWarning"]);
  sheet.addRow(["PRJ-01", "Dự án 1", "Router", "PN-01", "SN-01", "KH-01", "Cisco", new Date(2021, 4, 15), new Date(2023, 5, 15), "OK", "OK"]);
  sheet.addRow(["PRJ-02", "", "Router", "PN-02", "SN-02", "KH-02", "Cisco", new Date(2021, 4, 15), new Date(2023, 5, 15), "OK", "OK"]);
  const buffer = await workbook.xlsx.writeBuffer();
  return { name: "Project-Database.xlsx", arrayBuffer: async () => buffer } as unknown as File;
}

async function createSingleValidRowWorkbookFile(): Promise<File> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Tổng hợp");
  sheet.addRow(["ProjectCode", "ProjectName", "DeviceName", "PartNumbet", "SerialNumber", "Customer", "Supplier", "StartDate", "EndDate", "CustomerWarning", "VendorWarning"]);
  sheet.addRow(["PRJ-01", "Dự án 1", "Router", "PN-01", "SN-01", "KH-01", "Cisco", new Date(2021, 4, 15), new Date(2023, 5, 15), "OK", "OK"]);
  const buffer = await workbook.xlsx.writeBuffer();
  return { name: "Project-Database.xlsx", arrayBuffer: async () => buffer } as unknown as File;
}

async function createConflictingDeviceWorkbookFile(): Promise<File> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Tổng hợp");
  sheet.addRow(["ProjectCode", "ProjectName", "DeviceName", "PartNumbet", "SerialNumber", "Customer", "Supplier"]);
  sheet.addRow(["PRJ-01", "Dự án 1", "Thiết bị A", "PN-01", "SN-DUP", "KH-01", "Cisco"]);
  sheet.addRow(["PRJ-02", "Dự án 2", "Thiết bị B", "PN-01", "SN-DUP", "KH-02", "F5"]);
  const buffer = await workbook.xlsx.writeBuffer();
  return { name: "Project-Database-conflict.xlsx", arrayBuffer: async () => buffer } as unknown as File;
}

const ImportProbe: React.FC<{
  onReady: (vm: ReturnType<typeof useProjectDataImportVM>) => void;
  spHttpClient?: any;
  auditService?: any;
  importBatchLogRepository?: any;
  currentUser?: { email: string; displayName?: string };
}> = ({ onReady, spHttpClient, auditService: auditServiceOverride, importBatchLogRepository, currentUser }) => {
  const client = spHttpClient || ({} as any);
  const defaultAuditService = React.useMemo(
    () => new ProjectDeviceAuditService(new ProjectDeviceAuditRepository(client, "https://example.test")),
    [client],
  );
  const vm = useProjectDataImportVM({
    dependencies: {
      deviceAuditService: auditServiceOverride || defaultAuditService,
      importService: new ProjectDataImportService(client, "https://example.test"),
      previewService: { preview: async (records, audit) => buildProjectImportPreview(records, audit.devices, []) },
      historyService: new ProjectImportHistoryService(
        importBatchLogRepository || new ImportBatchLogRepository(client, "https://example.test"),
        { list: async () => ({ items: [] }), read: async () => null },
      ),
    },
    currentUser,
  });
  React.useEffect(() => { onReady(vm); });
  return null;
};

const noIssuesAuditService = {
  audit: async () => ({
    excelRowCount: 0, excelSerialCount: 0, sharePointDeviceCount: 0, existingSourceRowCount: 0,
    devices: [], matchedDeviceCount: 0, affectedDeviceCount: 0, newDeviceCount: 0, sharePointOnlyDeviceCount: 0,
    attentionDeviceCount: 0, attentionIssueCount: 0, issues: [],
  }),
  createCsv: () => ({ fileName: "audit.csv", mimeType: "text/csv;charset=utf-8" as const, content: "" }),
};

const migratedGet = () => jest.fn().mockImplementation(async (url: string) => ({ ok: true, json: async () => ({ value: url.includes("/fields?") ? [
  { InternalName: "ProjectId", TypeAsString: "Lookup", Required: true, Indexed: true },
  { InternalName: "ProjectPOId", TypeAsString: "Lookup", Required: false },
  { InternalName: "SupportStartAt", TypeAsString: "DateTime" },
  { InternalName: "SupportEndAt", TypeAsString: "DateTime" },
  { InternalName: "ProjectPODeviceKey", TypeAsString: "Text", EnforceUniqueValues: true },
] : [] }) }));

const waitUntilExistingCheckSettles = async (getLatest: () => ReturnType<typeof useProjectDataImportVM> | undefined): Promise<void> => {
  await act(async () => {
    for (let i = 0; i < 20 && getLatest()!.isCheckingExisting; i++) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  });
};

describe("useProjectDataImportVM", () => {
  it("previews column mapping and row errors without writing to SharePoint before import is confirmed", async () => {
    let latest: ReturnType<typeof useProjectDataImportVM> | undefined;
    let renderer: ReturnType<typeof create>;
    await act(async () => { renderer = create(React.createElement(ImportProbe, { onReady: vm => { latest = vm; } })); });

    await act(async () => { await latest!.handleFileChange(await createWorkbookFile()); });

    expect(latest!.records).toHaveLength(2);
    expect(latest!.columnMapping).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: "projectCode", matchedHeader: "ProjectCode" }),
      expect.objectContaining({ field: "supplier", matchedHeader: "Supplier" }),
      expect.objectContaining({ field: "po", matchedHeader: undefined }),
    ]));
    expect(latest!.previewErrors).toEqual([expect.objectContaining({ sourceRow: 3, message: expect.stringContaining("Tên dự án") })]);
    expect(latest!.result).toBeNull();

    renderer!.unmount();
  });

  it("reports how many previewed rows already exist on SharePoint before import is confirmed", async () => {
    const get = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ value: [{ Id: 1, SerialNumberNormalized: "SN-01" }] }) });
    const post = jest.fn();
    const spHttpClient = { get, post };
    let latest: ReturnType<typeof useProjectDataImportVM> | undefined;
    let renderer: ReturnType<typeof create>;
    await act(async () => { renderer = create(React.createElement(ImportProbe, { spHttpClient, onReady: vm => { latest = vm; } })); });

    await act(async () => { await latest!.handleFileChange(await createWorkbookFile()); });
    await waitUntilExistingCheckSettles(() => latest);

    expect(latest!.existingRowCount).toBe(1);
    expect(latest!.deviceAuditResult?.existingSourceRowCount).toBe(1);
    expect(latest!.canExportAudit).toBe(true);
    expect(latest!.blockingDeviceIssueCount).toBe(0);
    expect(post).not.toHaveBeenCalled();

    renderer!.unmount();
  });

  it("does not start importing while the device audit has a blocking Excel issue", async () => {
    const get = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ value: [] as Array<Record<string, unknown>> }) });
    const post = jest.fn();
    const spHttpClient = { get, post };
    let latest: ReturnType<typeof useProjectDataImportVM> | undefined;
    let renderer: ReturnType<typeof create>;
    await act(async () => { renderer = create(React.createElement(ImportProbe, { spHttpClient, onReady: vm => { latest = vm; } })); });

    await act(async () => { await latest!.handleFileChange(await createConflictingDeviceWorkbookFile()); });
    await waitUntilExistingCheckSettles(() => latest);

    expect(latest!.blockingDeviceIssueCount).toBe(1);
    await act(async () => { await latest!.startImport(); });
    expect(latest!.error).toBeNull();
    expect(post).not.toHaveBeenCalled();

    renderer!.unmount();
  });

  it("tracks step-by-step progress and closes checking modal upon completion", async () => {
    const get = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ value: [{ Id: 1, SerialNumberNormalized: "SN-01" }] }) });
    const spHttpClient = { get, post: jest.fn() };
    let latest: ReturnType<typeof useProjectDataImportVM> | undefined;
    let renderer: ReturnType<typeof create>;
    await act(async () => { renderer = create(React.createElement(ImportProbe, { spHttpClient, onReady: vm => { latest = vm; } })); });

    expect(latest!.isCheckingModalOpen).toBe(false);
    expect(latest!.checkSteps).toHaveLength(3);

    await act(async () => { await latest!.handleFileChange(await createWorkbookFile()); });

    expect(latest!.checkSteps[0].status).toBe("completed");
    expect(latest!.checkSteps[0].detail).toContain("2 dòng");
    expect(latest!.checkSteps[1].status).toBe("completed");
    expect(latest!.checkSteps[1].detail).toContain("cột");
    expect(latest!.checkSteps[2].status).toBe("completed");
    expect(latest!.checkSteps[2].detail).toContain("1 dòng đã có");
    expect(latest!.isCheckingModalOpen).toBe(false);

    renderer!.unmount();
  });

  it("marks failed step with error status and keeps checking modal open when an error occurs", async () => {
    const invalidFile = { name: "invalid.txt", size: 100 } as unknown as File;
    let latest: ReturnType<typeof useProjectDataImportVM> | undefined;
    let renderer: ReturnType<typeof create>;
    await act(async () => { renderer = create(React.createElement(ImportProbe, { onReady: vm => { latest = vm; } })); });

    await act(async () => { await latest!.handleFileChange(invalidFile); });

    expect(latest!.isCheckingModalOpen).toBe(true);
    expect(latest!.error).toContain("Chỉ hỗ trợ tập tin .xlsx hoặc .csv.");
    expect(latest!.checkSteps[0].status).toBe("error");
    expect(latest!.checkSteps[0].detail).toContain("Chỉ hỗ trợ tập tin .xlsx hoặc .csv.");

    act(() => { latest!.closeCheckingModal(); });
    expect(latest!.isCheckingModalOpen).toBe(false);

    renderer!.unmount();
  });

  it("logs a completed import batch with the file name, uploader and row counts after a successful import", async () => {
    const get = migratedGet();
    let nextId = 1;
    const post = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ Id: nextId++ }) });
    const spHttpClient = { get, post };
    const logBatch = jest.fn().mockResolvedValue(undefined);
    const currentUser = { email: "minh842657913@gmail.com", displayName: "Nguyễn Văn Minh" };
    let latest: ReturnType<typeof useProjectDataImportVM> | undefined;
    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(React.createElement(ImportProbe, {
        spHttpClient, importBatchLogRepository: { logBatch }, currentUser, onReady: vm => { latest = vm; },
      }));
    });

    await act(async () => { await latest!.handleFileChange(await createSingleValidRowWorkbookFile()); });
    await waitUntilExistingCheckSettles(() => latest);
    await act(async () => { await latest!.startImport(); });

    expect(latest!.error).toBeNull();
    expect(logBatch).toHaveBeenCalledTimes(1);
    const [entry, attachment] = logBatch.mock.calls[0];
    expect(entry).toMatchObject({
      fileName: "Project-Database.xlsx",
      importedByEmail: "minh842657913@gmail.com",
      importedByName: "Nguyễn Văn Minh",
      totalRows: 1,
      newRows: 1,
      skippedRows: 0,
      failedRows: 0,
      conflictRows: 0,
      status: "Completed",
    });
    expect(attachment).toEqual(expect.arrayContaining([expect.objectContaining({ fileName: "du-lieu-nhap-v1.json" })]));

    renderer!.unmount();
  });

  it("logs a Failed batch with the error message when the import throws before any row is written", async () => {
    const post = jest.fn();
    const logBatch = jest.fn().mockResolvedValue(undefined);
    let latest: ReturnType<typeof useProjectDataImportVM> | undefined;
    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(React.createElement(ImportProbe, {
        spHttpClient: { get: jest.fn(), post },
        auditService: noIssuesAuditService,
        importBatchLogRepository: { logBatch },
        onReady: vm => { latest = vm; },
      }));
    });

    await act(async () => { await latest!.handleFileChange(await createConflictingDeviceWorkbookFile()); });
    await act(async () => { await latest!.startImport(); });

    expect(latest!.error).toBeNull();
    expect(post).not.toHaveBeenCalled();
    expect(logBatch).not.toHaveBeenCalled();

    renderer!.unmount();
  });

  it("still reports the import result to the user when the batch history log write itself fails", async () => {
    const get = migratedGet();
    let nextId = 1;
    const post = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ Id: nextId++ }) });
    const logBatch = jest.fn().mockRejectedValue(new Error("SharePoint list not found"));
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);
    let latest: ReturnType<typeof useProjectDataImportVM> | undefined;
    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(React.createElement(ImportProbe, {
        spHttpClient: { get, post }, importBatchLogRepository: { logBatch }, onReady: vm => { latest = vm; },
      }));
    });

    await act(async () => { await latest!.handleFileChange(await createSingleValidRowWorkbookFile()); });
    await waitUntilExistingCheckSettles(() => latest);
    await act(async () => { await latest!.startImport(); });

    expect(latest!.error).toBeNull();
    expect(latest!.result?.importedRows).toBe(1);
    expect(consoleError).toHaveBeenCalledWith(expect.stringContaining("project-data-import-batch-log-failed"));
    expect(latest!.historyWarning).toContain("Không lưu đầy đủ lịch sử nhập:");

    consoleError.mockRestore();
    renderer!.unmount();
  });
});
