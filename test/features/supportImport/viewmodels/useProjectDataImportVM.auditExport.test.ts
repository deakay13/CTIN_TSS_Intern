import * as React from "react";
import { act, create, ReactTestRenderer } from "react-test-renderer";
import { saveAs } from "file-saver";
import { useProjectDataImportVM } from "@features/supportImport/viewmodels/useProjectDataImportVM";
import { ProjectDeviceAuditWorkbook } from "@features/supportImport/services/ProjectDeviceAuditWorkbook";
import type { IProjectDataImportDependencies } from "@features/supportImport/models/IProjectDataImportDependencies";

jest.mock("file-saver", () => ({ saveAs: jest.fn() }));
jest.mock("@features/supportImport/services/ProjectDeviceAuditWorkbook", () => ({ ProjectDeviceAuditWorkbook: { create: jest.fn() } }));
jest.mock("@features/supportImport/services/ProjectDataParser", () => ({ ProjectDataParser: {
  parse: jest.fn().mockResolvedValue([]), detectColumnMapping: jest.fn().mockResolvedValue([]), getValidationErrors: jest.fn(),
} }));

const exporter = ProjectDeviceAuditWorkbook.create as jest.Mock;
const artifact = { fileName: "report.xlsx", blob: new Blob(["test"]) };
const audit = { devices: [], issues: [], existingSourceRowCount: 0, attentionDeviceCount: 0 };
const dependencies: IProjectDataImportDependencies = {
  deviceAuditService: { audit: jest.fn().mockResolvedValue(audit), createCsv: jest.fn() },
  previewService: { preview: jest.fn().mockResolvedValue([]) },
  importService: { importData: jest.fn() }, historyService: { save: jest.fn(), list: jest.fn(), read: jest.fn() },
};
let latest: ReturnType<typeof useProjectDataImportVM>;
const Probe: React.FC<{ enabled: boolean }> = ({ enabled }) => {
  latest = useProjectDataImportVM({ dependencies, enabled });
  return null;
};
let renderer: ReactTestRenderer;
async function prepare(): Promise<void> {
  await act(async () => { renderer = create(React.createElement(Probe, { enabled: true })); });
  await act(async () => { await latest.handleFileChange({ name: "nguon.xlsx", size: 10 } as File); });
}
describe("audit workbook download", () => {
  beforeEach(() => { jest.clearAllMocks(); exporter.mockResolvedValue(artifact); });
  afterEach(() => { act(() => renderer?.unmount()); });

  it("builds only on demand and saves the workbook without writing import data", async () => {
    await prepare();
    expect(exporter).not.toHaveBeenCalled();
    expect(dependencies.deviceAuditService.createCsv).not.toHaveBeenCalled();
    await act(async () => { await latest.exportDeviceAudit(); });
    expect(exporter).toHaveBeenCalledWith("nguon.xlsx", [], audit);
    expect(saveAs).toHaveBeenCalledWith(artifact.blob, "report.xlsx");
    expect(dependencies.importService.importData).not.toHaveBeenCalled();
  });

  it("surfaces export failure, unlocks the action and allows retry", async () => {
    await prepare();
    exporter.mockRejectedValueOnce(new Error("Export failed"));
    await act(async () => { await latest.exportDeviceAudit(); });
    expect(latest.auditExportError).toContain("Export failed");
    expect(latest.canExportAudit).toBe(true);
    await act(async () => { await latest.exportDeviceAudit(); });
    expect(latest.auditExportError).toBeNull();
    expect(saveAs).toHaveBeenCalledTimes(1);
  });

  it.each(["permission", "unmount"])("prevents duplicate exports and suppresses the download after %s", async (change) => {
    await prepare();
    let finish!: (value: typeof artifact) => void;
    exporter.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    let pending!: Promise<void>;
    act(() => { pending = latest.exportDeviceAudit(); });
    expect(latest.isExportingAudit).toBe(true);
    expect(latest.canExportAudit).toBe(false);
    await act(async () => { await latest.exportDeviceAudit(); });
    expect(exporter).toHaveBeenCalledTimes(1);
    act(() => { if (change === "permission") renderer.update(React.createElement(Probe, { enabled: false })); else renderer.unmount(); });
    await act(async () => { finish(artifact); await pending; });
    expect(saveAs).not.toHaveBeenCalled();
  });
});

