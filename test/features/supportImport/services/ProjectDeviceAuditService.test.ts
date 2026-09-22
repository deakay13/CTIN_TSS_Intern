import { ProjectDeviceAuditService } from "@features/supportImport/services/ProjectDeviceAuditService";
import type { IParsedProjectRecord } from "@features/supportImport/services/ProjectDataParser";
import type {
  IProjectDeviceAuditRepository,
  IProjectDeviceAuditSharePointItem,
} from "@features/supportImport/repositories/ProjectDeviceAuditRepository";

const record = (overrides: Partial<IParsedProjectRecord> = {}): IParsedProjectRecord => ({
  sourceRow: 2,
  projectCode: "PRJ-01",
  projectName: "Dự án 1",
  po: "",
  deviceName: "Thiết bị cân bằng tải",
  partNumber: "F5 BIG-IP 2000 Series",
  serialNumber: "f5-kbgq-oznu",
  customer: "Bảo Việt",
  startDate: "2021-05-13",
  endDate: "2024-07-08",
  supplier: "f5",
  startDateSup: "",
  endDateSup: "",
  customerWarning: "EXPIRED",
  vendorWarning: "EXPIRED",
  snWarranty: "",
  ...overrides,
});

const device = (overrides: Partial<IProjectDeviceAuditSharePointItem> = {}): IProjectDeviceAuditSharePointItem => ({
  id: 15,
  deviceCode: "f5-kbgq-oznu",
  serialNumber: "f5-kbgq-oznu",
  deviceName: "F5 BIG-IP 2000 Series",
  partNumber: "",
  vendorCode: "f5",
  supportStartAt: "",
  supportEndAt: "",
  ...overrides,
});

const repositoryWith = (devices: IProjectDeviceAuditSharePointItem[]): IProjectDeviceAuditRepository => ({
  getAllDevices: jest.fn().mockResolvedValue(devices),
});

describe("ProjectDeviceAuditService", () => {
  it("reports conflicting Excel values and missing SharePoint fields for a duplicated serial", async () => {
    const service = new ProjectDeviceAuditService(repositoryWith([device()]), () => new Date("2026-08-25T12:30:00Z"));
    const result = await service.audit([
      record({
        sourceRow: 13125,
        deviceName: "F5 BIG-IP 2000 Series",
        partNumber: "",
        supplier: "",
        startDateSup: "",
        endDateSup: "2024-07-08",
      }),
      record({ sourceRow: 24440 }),
    ]);

    expect(result.excelSerialCount).toBe(1);
    expect(result.existingSourceRowCount).toBe(2);
    expect(result.affectedDeviceCount).toBe(1);
    expect(result.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: "EXCEL_CONFLICT", field: "DeviceName", sourceRows: [13125, 24440] }),
      expect.objectContaining({ code: "SHAREPOINT_MISSING_VALUE", field: "PartNumber", suggestedValue: "F5 BIG-IP 2000 Series" }),
      expect.objectContaining({ code: "SHAREPOINT_VALUE_OVERWRITE", field: "SupportEndAt", suggestedValue: "2024-07-08" }),
    ]));
  });

  it("does not report an issue when the canonical Excel data matches SharePoint", async () => {
    const service = new ProjectDeviceAuditService(repositoryWith([
      device({
        deviceName: "Thiết bị cân bằng tải",
        partNumber: "F5 BIG-IP 2000 Series",
        supportStartAt: "2023-05-14T17:00:00Z",
        supportEndAt: "2024-05-14",
      }),
    ]));

    const result = await service.audit([record()]);

    expect(result.issues).toEqual([]);
    expect(result.matchedDeviceCount).toBe(1);
    expect(result.affectedDeviceCount).toBe(0);
  });

  it("accepts a blank Excel supplier when SharePoint already uses UNKNOWN or a real vendor", async () => {
    const service = new ProjectDeviceAuditService(repositoryWith([
      device({ id: 15, serialNumber: "SN-UNKNOWN", deviceCode: "SN-UNKNOWN", vendorCode: "UNKNOWN", deviceName: "Thiết bị cân bằng tải", partNumber: "F5 BIG-IP 2000 Series", supportStartAt: "2023-05-14T17:00:00Z", supportEndAt: "2024-05-14" }),
      device({ id: 16, serialNumber: "SN-REAL", deviceCode: "SN-REAL", vendorCode: "Cisco", deviceName: "Thiết bị cân bằng tải", partNumber: "F5 BIG-IP 2000 Series", supportStartAt: "2023-05-14T17:00:00Z", supportEndAt: "2024-05-14" }),
    ]));

    const result = await service.audit([
      record({ serialNumber: "SN-UNKNOWN", supplier: "" }),
      record({ sourceRow: 3, serialNumber: "SN-REAL", supplier: "" }),
    ]);

    expect(result.issues).toEqual([]);
    expect(result.matchedDeviceCount).toBe(2);
  });

  it("suggests replacing UNKNOWN when Excel provides a real supplier", async () => {
    const service = new ProjectDeviceAuditService(repositoryWith([
      device({ vendorCode: "UNKNOWN", deviceName: "Thiết bị cân bằng tải", partNumber: "F5 BIG-IP 2000 Series", supportStartAt: "2023-05-14T17:00:00Z", supportEndAt: "2024-05-14" }),
    ]));

    const result = await service.audit([record({ supplier: "Cisco" })]);

    expect(result.issues).toEqual([
      expect.objectContaining({
        code: "SHAREPOINT_MISSING_VALUE",
        field: "VendorId",
        sharePointValue: "UNKNOWN",
        suggestedValue: "Cisco",
        message: expect.stringContaining("hệ thống sẽ thay bằng “Cisco”"),
      }),
    ]);
  });

  it("reports rows without serial, missing SharePoint devices and SharePoint-only devices", async () => {
    const service = new ProjectDeviceAuditService(repositoryWith([
      device({ id: 99, serialNumber: "SP-ONLY", deviceCode: "SP-ONLY" }),
    ]));

    const result = await service.audit([
      record({ sourceRow: 8, serialNumber: "" }),
      record({ sourceRow: 9, serialNumber: "EXCEL-ONLY" }),
    ]);

    expect(result.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: "EXCEL_MISSING_SERIAL", sourceRows: [8] }),
      expect.objectContaining({ code: "SHAREPOINT_DEVICE_MISSING", serialNumber: "EXCEL-ONLY", sourceRows: [9] }),
      expect.objectContaining({ code: "SHAREPOINT_ONLY", serialNumber: "SP-ONLY", sharePointId: 99 }),
    ]));
  });

  it("excludes serials containing internal whitespace from reconciliation and all audit counts", async () => {
    const service = new ProjectDeviceAuditService(repositoryWith([
      device({ id: 99, serialNumber: "20 module", deviceCode: "20 module" }),
    ]));

    const result = await service.audit([
      record({ sourceRow: 8, serialNumber: "2 module", projectName: "" }),
    ]);

    expect(result.issues).toEqual([]);
    expect(result.devices).toEqual([]);
    expect(result).toMatchObject({
      excelRowCount: 0, excelSerialCount: 0, sharePointDeviceCount: 0,
      existingSourceRowCount: 0, newDeviceCount: 0, sharePointOnlyDeviceCount: 0,
    });
  });

  it("does not count new devices or SharePoint-only devices as attention-worthy — they are expected, not data problems", async () => {
    const service = new ProjectDeviceAuditService(repositoryWith([
      device({ id: 99, serialNumber: "SP-ONLY", deviceCode: "SP-ONLY" }),
    ]));

    const result = await service.audit([record({ sourceRow: 9, serialNumber: "EXCEL-ONLY" })]);

    expect(result.newDeviceCount).toBe(1);
    expect(result.sharePointOnlyDeviceCount).toBe(1);
    expect(result.attentionIssueCount).toBe(0);
    expect(result.attentionDeviceCount).toBe(0);
    expect(result.issues).toHaveLength(2);
  });

  it("reports support-date differences as automatic Excel-authoritative updates", async () => {
    const service = new ProjectDeviceAuditService(repositoryWith([
      device({ partNumber: "F5 BIG-IP 2000 Series", supportStartAt: "2021-05-31", supportEndAt: "2024-05-30" }),
    ]));

    const result = await service.audit([
      record({ startDateSup: "2022-05-15", endDateSup: "2024-05-14" }),
    ]);

    expect(result.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: "SHAREPOINT_VALUE_OVERWRITE", field: "SupportStartAt", suggestedValue: "2022-05-15" }),
      expect.objectContaining({ code: "SHAREPOINT_VALUE_OVERWRITE", field: "SupportEndAt", suggestedValue: "2024-05-14" }),
    ]));
    expect(result.attentionIssueCount).toBe(0);
    expect(result.attentionDeviceCount).toBe(0);
  });

  it("preserves support dates for one serial across projects without blocking", async () => {
    const service = new ProjectDeviceAuditService(repositoryWith([
      device({ deviceName: "Router", partNumber: "PN-01", supportStartAt: "2024-01-01", supportEndAt: "2024-12-31" }),
    ]));

    const result = await service.audit([
      record({ sourceRow: 2, projectCode: "PRJ-01", deviceName: "Router", partNumber: "PN-01", startDateSup: "2024-01-01", endDateSup: "2024-12-31" }),
      record({ sourceRow: 3, projectCode: "PRJ-02", deviceName: "Switch", partNumber: "PN-02", startDateSup: "2025-01-01", endDateSup: "2025-12-31" }),
    ]);

    expect(result.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: "SHAREPOINT_VALUE_OVERWRITE", field: "SupportStartAt" }),
      expect.objectContaining({ code: "SHAREPOINT_VALUE_OVERWRITE", field: "SupportEndAt" }),
    ]));
    expect(result.attentionDeviceCount).toBe(0);
  });

  it("still counts a real conflict as attention-worthy even alongside new and SharePoint-only devices", async () => {
    const service = new ProjectDeviceAuditService(repositoryWith([
      device({ id: 99, serialNumber: "SP-ONLY", deviceCode: "SP-ONLY" }),
    ]));

    const result = await service.audit([
      record({ sourceRow: 9, serialNumber: "EXCEL-ONLY" }),
      record({ sourceRow: 13, serialNumber: "DUP", deviceName: "Thiết bị A" }),
      record({ sourceRow: 14, serialNumber: "DUP", deviceName: "Thiết bị B" }),
    ]);

    expect(result.newDeviceCount).toBe(2); // EXCEL-ONLY and DUP both have no SharePoint counterpart yet
    expect(result.sharePointOnlyDeviceCount).toBe(1);
    expect(result.attentionDeviceCount).toBe(1); // only DUP has a real conflict
    expect(result.attentionIssueCount).toBeGreaterThan(0);
  });

  it("exports a BOM-prefixed CSV and neutralizes spreadsheet formulas", async () => {
    const service = new ProjectDeviceAuditService(repositoryWith([
      device({ vendorCode: "=HYPERLINK(\"https://example.test\")" }),
    ]), () => new Date("2026-08-25T12:30:00Z"));
    const result = await service.audit([record({ deviceName: "Thiết bị cân bằng tải" })]);

    const artifact = service.createCsv(result);

    expect(artifact.fileName).toBe("doi-soat-thiet-bi-20260825-123000.csv");
    expect(artifact.mimeType).toBe("text/csv;charset=utf-8");
    expect(artifact.content.startsWith("\uFEFF")).toBe(true);
    expect(artifact.content).toContain("'=HYPERLINK");
  });
});
