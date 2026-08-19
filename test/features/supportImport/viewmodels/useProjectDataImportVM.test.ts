import * as React from "react";
import { act, create } from "react-test-renderer";
import * as ExcelJS from "exceljs";

import { useProjectDataImportVM } from "@features/supportImport/viewmodels/useProjectDataImportVM";

async function createWorkbookFile(): Promise<File> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Tổng hợp");
  sheet.addRow(["ProjectCode", "ProjectName", "DeviceName", "PartNumbet", "SerialNumber", "Customer", "Supplier", "StartDate", "EndDate", "CustomerWarning", "VendorWarning"]);
  sheet.addRow(["PRJ-01", "Dự án 1", "Router", "PN-01", "SN-01", "KH-01", "Cisco", new Date(2021, 4, 15), new Date(2023, 5, 15), "OK", "OK"]);
  sheet.addRow(["PRJ-02", "", "Router", "PN-02", "SN-02", "KH-02", "Cisco", new Date(2021, 4, 15), new Date(2023, 5, 15), "OK", "OK"]);
  const buffer = await workbook.xlsx.writeBuffer();
  return { name: "Project-Database.xlsx", arrayBuffer: async () => buffer } as unknown as File;
}

const ImportProbe: React.FC<{ onReady: (vm: ReturnType<typeof useProjectDataImportVM>) => void; spHttpClient?: any }> = ({ onReady, spHttpClient }) => {
  const vm = useProjectDataImportVM({ spHttpClient: spHttpClient || ({} as any), siteUrl: "https://example.test" });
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
    const spHttpClient = { get, post: jest.fn() };
    let latest: ReturnType<typeof useProjectDataImportVM> | undefined;
    let renderer: ReturnType<typeof create>;
    await act(async () => { renderer = create(React.createElement(ImportProbe, { spHttpClient, onReady: vm => { latest = vm; } })); });

    await act(async () => { await latest!.handleFileChange(await createWorkbookFile()); });
    await waitUntilExistingCheckSettles(() => latest);

    expect(latest!.existingRowCount).toBe(1);

    renderer!.unmount();
  });
});
