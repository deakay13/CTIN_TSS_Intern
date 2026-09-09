import type { IParsedProjectRecord } from "@features/supportImport/services/ProjectDataParser";
import {
  isBlockingProjectDeviceSourceIssueCode,
  prepareProjectDeviceSource,
} from "@features/supportImport/services/ProjectDeviceSourcePolicy";

const record = (overrides: Partial<IParsedProjectRecord> = {}): IParsedProjectRecord => ({
  sourceRow: 2,
  projectCode: "PRJ-01",
  projectName: "Dự án",
  po: "",
  deviceName: "Thiết bị cân bằng tải",
  partNumber: "F5 BIG-IP 2000 Series",
  serialNumber: "f5-kbgq-oznu",
  customer: "Bảo Việt",
  startDate: "2021-05-13",
  endDate: "2024-07-08",
  supplier: "f5",
  startDateSup: "2023-05-15",
  endDateSup: "2024-05-14",
  customerWarning: "",
  vendorWarning: "",
  snWarranty: "",
  ...overrides,
});

describe("ProjectDeviceSourcePolicy", () => {
  it("shows conflicting values at their actual source rows, including Vietnamese dates", () => {
    const result = prepareProjectDeviceSource([
      record({ sourceRow: 3134, serialNumber: "FOC2001N0XM", deviceName: "PE_ASR9010C3003C", endDateSup: "2023-06-15" }),
      record({ sourceRow: 22936, serialNumber: "FOC2001N0XM", deviceName: "AGG-BDGTAN12", endDateSup: "2023-06-30" }),
    ]);
    const deviceNameMsg = result.issues.find(issue => issue.field === "DeviceName")?.message ?? "";
    expect(deviceNameMsg).toContain("FOC2001N0XM");
    expect(deviceNameMsg).toContain('dòng 3134: "PE_ASR9010C3003C"');
    expect(deviceNameMsg).toContain('dòng 22936: "AGG-BDGTAN12"');
    const supportEndMsg = result.issues.find(issue => issue.field === "SupportEndAt")?.message ?? "";
    expect(supportEndMsg).toContain('dòng 3134: "15/06/2023"');
    expect(supportEndMsg).toContain('dòng 22936: "30/06/2023"');
  });

  it("blocks duplicated serials whose device fields conflict", () => {
    const result = prepareProjectDeviceSource([
      record({
        sourceRow: 13125,
        deviceName: "F5 BIG-IP 2000 Series",
        partNumber: "",
        supplier: "",
        startDateSup: "",
        endDateSup: "2024-06-08",
      }),
      record({ sourceRow: 24440 }),
    ]);

    expect(result.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: "EXCEL_CONFLICT", field: "DeviceName", sourceRows: [13125, 24440] }),
      expect.objectContaining({ code: "EXCEL_CONFLICT", field: "SupportEndAt", sourceRows: [13125, 24440] }),
    ]));
    expect(result.issues.every(issue => isBlockingProjectDeviceSourceIssueCode(issue.code))).toBe(true);
  });

  it("uses the single non-empty canonical value for every row sharing a serial", () => {
    const result = prepareProjectDeviceSource([
      record({ sourceRow: 2, partNumber: "", supplier: "", startDateSup: "" }),
      record({ sourceRow: 3 }),
    ]);

    expect(result.issues).toEqual([]);
    expect(result.records).toHaveLength(2);
    expect(result.records[0]).toEqual(expect.objectContaining({
      partNumber: "F5 BIG-IP 2000 Series",
      supplier: "f5",
      startDateSup: "2023-05-15",
    }));
    expect(result.records[1]).toEqual(expect.objectContaining({
      partNumber: "F5 BIG-IP 2000 Series",
      supplier: "f5",
      startDateSup: "2023-05-15",
    }));
  });

  it("allows blank device names and part numbers, and leaves rows without serial out of device checks", () => {
    const result = prepareProjectDeviceSource([
      record({ sourceRow: 8, serialNumber: "" }),
      record({ sourceRow: 9, serialNumber: "SN-09", deviceName: "", partNumber: "", supplier: "" }),
    ]);

    expect(result.issues).toEqual([]);
  });

  it("excludes description-like serials with internal whitespace without creating an issue", () => {
    const result = prepareProjectDeviceSource([
      record({ sourceRow: 8, serialNumber: "2 module" }),
      record({ sourceRow: 9, serialNumber: " SN-09 " }),
    ]);

    expect(result.issues).toEqual([]);
    expect(result.records).toEqual([expect.objectContaining({ sourceRow: 9, serialNumber: " SN-09 " })]);
  });

  it("only flags conflicting device data when the serial repeats within the same project", () => {
    const differentProjects = prepareProjectDeviceSource([
      record({ sourceRow: 2, projectCode: "PRJ-01", deviceName: "Router", partNumber: "PN-01", startDateSup: "2025-01-01" }),
      record({ sourceRow: 3, projectCode: "PRJ-02", deviceName: "Switch", partNumber: "PN-02", startDateSup: "2026-01-01" }),
    ]);
    expect(differentProjects.issues).toEqual([]);

    const sameProject = prepareProjectDeviceSource([
      record({ sourceRow: 4, projectCode: "PRJ-03", deviceName: "Router" }),
      record({ sourceRow: 5, projectCode: "PRJ-03", deviceName: "Switch" }),
    ]);
    expect(sameProject.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: "EXCEL_CONFLICT", field: "DeviceName", sourceRows: [4, 5] }),
    ]));
  });
});
