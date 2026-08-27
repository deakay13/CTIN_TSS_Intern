import * as React from "react";
import { act, create } from "react-test-renderer";
import * as ExcelJS from "exceljs";

import { useProjectDataImportVM } from "@features/supportImport/viewmodels/useProjectDataImportVM";
import { ProjectDeviceAuditRepository } from "@features/supportImport/repositories/ProjectDeviceAuditRepository";
import { ProjectDeviceAuditService } from "@features/supportImport/services/ProjectDeviceAuditService";

async function createWorkbookFile(): Promise<File> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Tổng hợp");
  sheet.addRow(["ProjectCode", "ProjectName", "DeviceName", "PartNumbet", "SerialNumber", "Customer", "Supplier", "StartDate", "EndDate", "CustomerWarning", "VendorWarning"]);
  sheet.addRow(["PRJ-01", "Dự án 1", "Router", "PN-01", "SN-01", "KH-01", "Cisco", new Date(2021, 4, 15), new Date(2023, 5, 15), "OK", "OK"]);
  sheet.addRow(["PRJ-02", "", "Router", "PN-02", "SN-02", "KH-02", "Cisco", new Date(2021, 4, 15), new Date(2023, 5, 15), "OK", "OK"]);
  const buffer = await workbook.xlsx.writeBuffer();
  return { name: "Project-Database.xlsx", arrayBuffer: async () => buffer } as unknown as File;
}

async function createConflictingDeviceWorkbookFile(): Promise<File> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Tổng hợp");
  sheet.addRow(["ProjectCode", "ProjectName", "DeviceName", "PartNumbet", "SerialNumber", "Customer", "Supplier"]);
  sheet.addRow(["PRJ-01", "Dự án 1", "Thiết bị A", "PN-01", "SN-DUP", "KH-01", "Cisco"]);
  sheet.addRow(["PRJ-02", "Dự án 2", "Thiết bị B", "PN-01", "SN-DUP", "KH-02", "Cisco"]);
  const buffer = await workbook.xlsx.writeBuffer();
  return { name: "Project-Database-conflict.xlsx", arrayBuffer: async () => buffer } as unknown as File;
}

const ImportProbe: React.FC<{ onReady: (vm: ReturnType<typeof useProjectDataImportVM>) => void; spHttpClient?: any }> = ({ onReady, spHttpClient }) => {
  const client = spHttpClient || ({} as any);
  const auditService = React.useMemo(
    () => new ProjectDeviceAuditService(new ProjectDeviceAuditRepository(client, "https://example.test")),
    [client],
  );
  const vm = useProjectDataImportVM({ spHttpClient: client, siteUrl: "https://example.test", deviceAuditService: auditService });
  React.useEffect(() => { onReady(vm); });
  return null;
};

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
    expect(latest!.deviceAuditArtifact?.fileName).toMatch(/^doi-soat-thiet-bi-/);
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
    expect(latest!.error).toContain("Không thể nhập dữ liệu vì còn 1 lỗi dữ liệu thiết bị");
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
});
