import type * as ExcelJSModule from "exceljs";
import SlaDatabaseImportService from "@features/supportSla/services/SlaDatabaseImportService";
import type { ISlaAdministrationDataSource } from "@features/supportSla/models/ISlaAdministrationDataSource";
import type { ISlaPolicyAdministrationRecord } from "@features/supportSla/models/ISlaPolicyAdministration";

const ExcelJS = require("exceljs/dist/exceljs.min.js") as typeof ExcelJSModule;

const createFile = async (headers: string[], rows: Array<Array<string | number | undefined>>): Promise<File> => {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("SLA");
  worksheet.addRow(headers);
  rows.forEach((row) => worksheet.addRow(row));
  const buffer = await workbook.xlsx.writeBuffer();
  return { name: "sla.xlsx", arrayBuffer: async () => buffer } as unknown as File;
};

const createMultiSheetFile = async (): Promise<File> => {
  const workbook = new ExcelJS.Workbook();
  ["Miền Bắc", "Miền Nam"].forEach((name, index) => {
    const worksheet = workbook.addWorksheet(name);
    worksheet.addRow(["Mã SLA", "Project Code", "Priority", "Thời gian phản hồi (Phút)"]);
    worksheet.addRow([`SLA-0${index + 1}`, "", "Critical", 15 + index]);
  });
  const buffer = await workbook.xlsx.writeBuffer();
  return { name: "sla-multi-sheet.xlsx", arrayBuffer: async () => buffer } as unknown as File;
};

const policy = (id: number, code: string): ISlaPolicyAdministrationRecord => ({
  id,
  code,
  name: code,
  version: 1,
  status: "Published",
  calendarType: "BusinessHours",
  businessCalendarId: 1,
  responseMinutes: 30,
  effectiveFrom: "2026-01-01T00:00:00.000Z",
} as ISlaPolicyAdministrationRecord);

describe("SLA Excel import preflight workflow", () => {
  it.each([
    ["definitions", "mau-import-chinh-sach-sla.xlsx", 9],
    ["warnings", "mau-import-chinh-sach-canh-bao.xlsx", 6],
  ] as const)("creates a canonical %s template that is recognized without manual mapping", async (mode, fileName, columnCount) => {
    const artifact = await SlaDatabaseImportService.createImportTemplate(mode);
    const file = { name: artifact.fileName, arrayBuffer: async () => artifact.bytes.buffer } as unknown as File;

    const inspection = await SlaDatabaseImportService.inspectFile(file, mode);

    expect(artifact.fileName).toBe(fileName);
    expect(inspection.isCompatible).toBe(true);
    expect(inspection.missingFields).toEqual([]);
    expect(inspection.columns).toHaveLength(columnCount);
    expect(Object.values(inspection.suggestedMapping).filter(Boolean)).toHaveLength(columnCount);
  });

  it("inspects and parses every worksheet without requiring an SLA sheet name", async () => {
    const file = await createMultiSheetFile();

    const inspection = await SlaDatabaseImportService.inspectFile(file, "definitions");
    const rows = await SlaDatabaseImportService.parseFile(file, { calendarId: 1 });

    expect(inspection.sheetNames).toEqual(["Miền Bắc", "Miền Nam"]);
    expect(rows.map((row) => [row.key, row.sheetName, row.draft?.code])).toEqual([
      ["Miền Bắc:2", "Miền Bắc", "SLA-01"],
      ["Miền Nam:2", "Miền Nam", "SLA-02"],
    ]);

    const publishPolicyCommand = jest.fn(async ({ draft }) => policy(2, draft.code));
    const service = new SlaDatabaseImportService({ publishPolicyCommand } as unknown as ISlaAdministrationDataSource);
    const result = await service.importFile(file, {
      calendarId: 1,
      selectedRowKeys: ["Miền Nam:2"],
    });

    expect(result.imported.map((item) => item.code)).toEqual(["SLA-02"]);
    expect(publishPolicyCommand).toHaveBeenCalledTimes(1);
  });

  it("suggests aliases but keeps the mapping editable before parsing", async () => {
    const file = await createFile(
      ["SLA Code", "Mã dự án", "Severity", "Response Minutes"],
      [["SLA-01", "PRJ-01", "Critical", 15]],
    );

    const inspection = await SlaDatabaseImportService.inspectFile(file, "definitions");

    expect(inspection.suggestedMapping["mãsla"]).toBe(1);
    expect(inspection.suggestedMapping.projectcode).toBe(2);
    expect(inspection.suggestedMapping.priority).toBe(3);
    expect(inspection.suggestedMapping["thờigianphảnhồiphút"]).toBe(4);
    expect(inspection.isCompatible).toBe(false);
    expect(inspection.missingFields.map((field) => field.label)).toEqual([
      "Mô tả",
      "Bao gồm thứ bảy, chủ nhật",
      "Thời gian onsite (tiếng)",
      "Thời gian xử lý tạm thời (tiếng)",
      "Thời gian xử lý triệt để (day)",
    ]);
  });

  it("recognizes a complete compatible file even when columns use aliases and a different order", async () => {
    const file = await createFile(
      ["Resolution Days", "SLA Code", "Description", "Mã dự án", "Severity", "Weekend", "Response Minutes", "Onsite Hours", "Workaround Hours"],
      [[1, "SLA-01", "Mẫu", "PRJ-01", "Critical", "Có", 15, 2, 4]],
    );

    const inspection = await SlaDatabaseImportService.inspectFile(file, "definitions");

    expect(inspection.isCompatible).toBe(true);
    expect(inspection.missingFields).toEqual([]);
    expect(Object.values(inspection.suggestedMapping).filter(Boolean)).toHaveLength(9);
  });

  it("always exposes L3 and Leader warning targets even when the workbook has no matching columns", async () => {
    const file = await createFile(
      ["Mã SLA", "Mức cảnh báo SLA-Respond (phút)", "Mức cảnh báo SLA-L1(Day)", "Mức cảnh báo SLA-L2(Day)"],
      [["SLA-01", 10, 1, 2]],
    );

    const inspection = await SlaDatabaseImportService.inspectFile(file, "warnings");

    expect(inspection.fields.map((field) => field.label)).toEqual([
      "Mã SLA",
      "Cảnh báo Response",
      "Cảnh báo L1",
      "Cảnh báo L2",
      "Cảnh báo L3",
      "Cảnh báo Leader",
    ]);
    expect(inspection.suggestedMapping["mứccảnhbáosla-l3day"]).toBeUndefined();
    expect(inspection.suggestedMapping["mứccảnhbáosla-leaderday"]).toBeUndefined();
  });

  it("parses user-confirmed column mappings when source headers are unfamiliar", async () => {
    const file = await createFile(
      ["Cột A", "Cột B", "Cột C", "Cột D"],
      [["SLA-MAPPED", "PRJ-01", "Critical", 25]],
    );

    const rows = await SlaDatabaseImportService.parseFile(file, {
      calendarId: 1,
      columnMapping: {
        "mãsla": 1,
        projectcode: 2,
        priority: 3,
        "thờigianphảnhồiphút": 4,
      },
    });

    expect(rows[0].draft?.code).toBe("SLA-MAPPED");
    expect(rows[0].draft?.responseMinutes).toBe(25);
    expect(rows[0].source.projectCodes).toEqual(["prj-01"]);
  });

  it("imports only definition rows explicitly selected after preview", async () => {
    const file = await createFile(
      ["Mã SLA", "Project Code", "Priority", "Thời gian phản hồi (Phút)"],
      [["SLA-01", "", "Critical", 15], ["SLA-02", "", "High", 30]],
    );
    const publishPolicyCommand = jest.fn(async ({ draft }) => policy(draft.code === "SLA-01" ? 1 : 2, draft.code));
    const dataSource = {
      loadPolicies: jest.fn(async () => []),
      publishPolicyCommand,
      saveMapping: jest.fn(),
    } as unknown as ISlaAdministrationDataSource;

    const service = new SlaDatabaseImportService(dataSource);
    const result = await service.importFile(file, {
      calendarId: 1,
      skipExisting: true,
      selectedRowNumbers: [3],
    });

    expect(result.imported.map((item) => item.code)).toEqual(["SLA-02"]);
    expect(publishPolicyCommand).toHaveBeenCalledTimes(1);
  });

  it("keeps an SLA selectable while warning that an unknown project mapping will be skipped", async () => {
    const file = await createFile(
      ["Mã SLA", "Project Code", "Priority", "Thời gian phản hồi (Phút)"],
      [["SLA-01", "UNKNOWN", "Critical", 15]],
    );
    const dataSource = {
      loadPolicies: jest.fn(async () => []),
    } as unknown as ISlaAdministrationDataSource;

    const rows = await new SlaDatabaseImportService(dataSource).previewDefinitions(file, {
      calendarId: 1,
      projects: [{ id: 1, code: "PRJ-01", name: "Project 1" }],
    });

    expect(rows[0].outcome).toBe("Create");
    expect(rows[0].errors).toEqual([]);
    expect(rows[0].warnings).toContain("Không tìm thấy dự án có mã 'unknown'; SLA vẫn được nhập nhưng liên kết này sẽ bị bỏ qua.");
  });

  it("keeps non-empty rows with a missing SLA code visible as validation errors", async () => {
    const file = await createFile(
      ["Mã SLA", "Project Code", "Priority", "Thời gian phản hồi (Phút)", "Thời gian xử lý triệt để (Day)"],
      [["", "PRJ-01", "Critical", 15, "1,5 giờ"]],
    );

    const rows = await SlaDatabaseImportService.parseFile(file, { calendarId: 1 });

    expect(rows).toHaveLength(1);
    expect(rows[0].error).toBe("Mã SLA không được để trống.");
  });

  it("accepts Vietnamese duration units and decimal commas", async () => {
    const file = await createFile(
      ["Mã SLA", "Project Code", "Priority", "Thời gian phản hồi (Phút)", "Thời gian xử lý triệt để (Day)"],
      [["SLA-01", "", "Critical", "15 phút", "1,5 giờ"]],
    );

    const rows = await SlaDatabaseImportService.parseFile(file, { calendarId: 1 });

    expect(rows[0].draft?.responseMinutes).toBe(15);
    expect(rows[0].draft?.resolutionMinutes).toBe(90);
  });

  it("expands warning thresholds for independent selection and skips existing warnings", async () => {
    const file = await createFile(
      ["Mã SLA", "Mức cảnh báo SLA-Respond (phút)", "Mức cảnh báo SLA-L1(Day)"],
      [["sla-01", 10, 2]],
    );
    const saveWarning = jest.fn(async (warning) => ({ ...warning, id: 99 }));
    const dataSource = { saveWarning } as unknown as ISlaAdministrationDataSource;
    const service = new SlaDatabaseImportService(dataSource);
    const policies = [policy(7, "SLA-01")];
    const existingWarnings = [{
      id: 4,
      slaDefinitionId: 7,
      milestone: "Response",
      thresholdMinutes: 10,
      action: "Warn",
      recipientTargets: ["Assignee"],
      notificationChannels: ["Email"],
      isActive: true,
      warningKey: "existing",
    }] as const;

    const preview = await service.previewWarnings(file, { policies, existingWarnings });
    expect(preview.map((row) => [row.key, row.outcome])).toEqual([
      ["2:Warn", "Existing"],
      ["2:L1", "Create"],
    ]);

    const result = await service.importWarnings(file, {
      policies,
      existingWarnings,
      skipExisting: true,
      selectedWarningKeys: ["2:L1"],
    });
    expect(result.imported).toHaveLength(1);
    expect(result.imported[0].action).toBe("L1");
    expect(saveWarning).toHaveBeenCalledTimes(1);
  });
});
