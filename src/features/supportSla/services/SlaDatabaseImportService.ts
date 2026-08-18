import type * as ExcelJSModule from "exceljs";

const ExcelJS = require("exceljs/dist/exceljs.min.js") as typeof ExcelJSModule;

import type {
  ISlaAdministrationDataSource,
} from "../models/ISlaAdministrationDataSource";
import type {
  ISlaPolicyAdministrationRecord,
  ISlaPolicyDraftInput,
  ISlaRecipientPermissionSetReference,
  ISlaWarningPolicyDefinition,
  SlaWarningAction,
  SlaWarningMilestone,
  SlaWarningNotificationChannel,
  SlaPolicyLifecycleStatus,
} from "../models/ISlaPolicyAdministration";

const SHEET_NAME = "SLA";
const DEFAULT_EFFECTIVE_FROM = (): string => new Date().toISOString();

export interface ISlaDatabaseImportOptions {
  /** Required because DATABASE_SLA.xlsx has no CalendarId column. */
  calendarId: number;
  effectiveFrom?: string;
  effectiveTo?: string;
  status?: SlaPolicyLifecycleStatus;
  /** When true, existing SLA codes are reported as skipped instead of failing. */
  skipExisting?: boolean;
}

export interface ISlaDatabaseImportRow {
  rowNumber: number;
  draft?: ISlaPolicyDraftInput;
  source: {
    projectCodes: string[];
    priority?: string;
    weekendIncluded: boolean;
    warningValues: Record<string, string>;
  };
  error?: string;
}

export interface ISlaDatabaseImportResult {
  totalRows: number;
  imported: readonly ISlaPolicyAdministrationRecord[];
  skipped: readonly { rowNumber: number; code: string; reason: string }[];
  invalid: readonly ISlaDatabaseImportRow[];
  ignoredSourceColumns: readonly string[];
}

export interface ISlaDatabaseExportArtifact {
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
}

export interface ISlaWarningImportOptions {
  policies: readonly ISlaPolicyAdministrationRecord[];
  existingWarnings?: readonly ISlaWarningPolicyDefinition[];
  recipientPermissionSets: readonly ISlaRecipientPermissionSetReference[];
  notificationChannels?: readonly SlaWarningNotificationChannel[];
  skipExisting?: boolean;
}

export interface ISlaWarningImportResult {
  totalRows: number;
  imported: readonly ISlaWarningPolicyDefinition[];
  skipped: readonly { rowNumber: number; slaCode: string; reason: string }[];
  invalid: readonly { rowNumber: number; slaCode: string; error: string }[];
}

interface IParsedWarningRow {
  rowNumber: number;
  slaCode: string;
  thresholds: readonly {
    action: SlaWarningAction;
    milestone: SlaWarningMilestone;
    thresholdMinutes: number;
  }[];
  error?: string;
}

type CellValue = ExcelJSModule.Cell["value"];

/**
 * Imports the SLA sheet into the same contract used by SlaDefinitionFlow.
 * Project mappings and warning policies are deliberately not written here;
 * those columns belong to TSS_ProjectSLAMappings and TSS_SLAWarnings.
 */
export default class SlaDatabaseImportService {
  public constructor(private readonly dataSource: ISlaAdministrationDataSource) {}

  public async importFile(
    file: File,
    options: ISlaDatabaseImportOptions,
  ): Promise<ISlaDatabaseImportResult> {
    const rows = await SlaDatabaseImportService.parseFile(file, options);
    const imported: ISlaPolicyAdministrationRecord[] = [];
    const invalid = rows.filter((row) => row.error);
    const skipped: { rowNumber: number; code: string; reason: string }[] = [];
    const existingCodes = options.skipExisting
      ? new Set((await this.dataSource.loadPolicies()).map((item) => item.code.trim()))
      : new Set<string>();

    for (const row of rows) {
      if (!row.draft || row.error) continue;
      const code = row.draft.code;
      if (existingCodes.has(code)) {
        skipped.push({ rowNumber: row.rowNumber, code, reason: "SLA code đã tồn tại." });
        continue;
      }
      const saved = await this.dataSource.publishPolicyCommand({
        intent: "CreateNewCode",
        draft: row.draft,
      });
      imported.push(saved);
      existingCodes.add(code);
    }

    return {
      totalRows: rows.length,
      imported,
      skipped,
      invalid,
      ignoredSourceColumns: [
        "Project Code → TSS_ProjectSLAMappings (cần ProjectId lookup)",
        "Priority → TSS_ProjectSLAMappings.Priority / SeverityId lookup",
        "Mức cảnh báo SLA-* → TSS_SLAWarnings",
        "Bao gồm thứ bảy, chủ nhật → cấu hình Business Calendar",
      ],
    };
  }

  public async importWarnings(
    file: File,
    options: ISlaWarningImportOptions,
  ): Promise<ISlaWarningImportResult> {
    if (!options.recipientPermissionSets.length) {
      throw new Error("Không có nhóm quyền ADM để gán cho chính sách cảnh báo.");
    }
    const rows = await SlaDatabaseImportService.parseWarningFile(file);
    const policyByCode = new Map(options.policies.map((policy) => [policy.code.trim(), policy]));
    const existingKeys = new Set(
      (options.existingWarnings || []).map((warning) =>
        [warning.slaDefinitionId, warning.milestone, warning.thresholdMinutes, warning.action].join(":")),
    );
    const imported: ISlaWarningPolicyDefinition[] = [];
    const skipped: { rowNumber: number; slaCode: string; reason: string }[] = [];
    const invalid: { rowNumber: number; slaCode: string; error: string }[] = [];
    const channels = options.notificationChannels && options.notificationChannels.length
      ? options.notificationChannels
      : ["Email" as SlaWarningNotificationChannel];

    for (const row of rows) {
      if (row.error) {
        invalid.push({ rowNumber: row.rowNumber, slaCode: row.slaCode, error: row.error });
        continue;
      }
      const policy = policyByCode.get(row.slaCode);
      if (!policy) {
        invalid.push({ rowNumber: row.rowNumber, slaCode: row.slaCode, error: "Không tìm thấy SLA Definition tương ứng." });
        continue;
      }
      if (!row.thresholds.length) {
        skipped.push({ rowNumber: row.rowNumber, slaCode: row.slaCode, reason: "Dòng không có ngưỡng cảnh báo." });
        continue;
      }
      for (const threshold of row.thresholds) {
        const key = [policy.id, threshold.milestone, threshold.thresholdMinutes, threshold.action].join(":");
        if (options.skipExisting && existingKeys.has(key)) {
          skipped.push({ rowNumber: row.rowNumber, slaCode: row.slaCode, reason: `Cảnh báo ${threshold.action} đã tồn tại.` });
          continue;
        }
        try {
          const saved = await this.dataSource.saveWarning({
            id: 0,
            slaDefinitionId: policy.id,
            milestone: threshold.milestone,
            thresholdMinutes: threshold.thresholdMinutes,
            action: threshold.action,
            recipientPermissionSets: options.recipientPermissionSets,
            notificationChannels: channels,
            isActive: true,
            warningKey: "",
          });
          imported.push(saved);
          existingKeys.add(key);
        } catch (error) {
          invalid.push({
            rowNumber: row.rowNumber,
            slaCode: row.slaCode,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
    }
    return { totalRows: rows.length, imported, skipped, invalid };
  }

  public static async parseWarningFile(file: File): Promise<IParsedWarningRow[]> {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await file.arrayBuffer());
    const worksheet = workbook.getWorksheet(SHEET_NAME);
    if (!worksheet) throw new Error(`Không tìm thấy sheet '${SHEET_NAME}'.`);
    const headers = new Map<string, number>();
    worksheet.getRow(1).eachCell({ includeEmpty: true }, (cell, columnNumber) => {
      const key = SlaDatabaseImportService.headerKey(cell.text || cell.value);
      if (key) headers.set(key, columnNumber);
    });
    const codeColumn = headers.get("mãsla");
    if (!codeColumn) throw new Error("Thiếu cột Mã SLA trong sheet SLA.");
    const results: IParsedWarningRow[] = [];
    for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber += 1) {
      const row = worksheet.getRow(rowNumber);
      const slaCode = SlaDatabaseImportService.cellText(row, codeColumn).trim();
      if (!slaCode) continue;
      try {
        const thresholds = [
          ["mứccảnhbáosla-respondphút", "Warn", "Response", "minute"],
          ["mứccảnhbáosla-l1day", "L1", "Resolution", "day"],
          ["mứccảnhbáosla-l2day", "L2", "Resolution", "day"],
        ] as const;
        const parsed = thresholds.reduce<Array<{
          action: SlaWarningAction;
          milestone: SlaWarningMilestone;
          thresholdMinutes: number;
        }>>((items, [header, action, milestone, unit]) => {
          const value = SlaDatabaseImportService.warningThreshold(row, headers.get(header), unit);
          if (value !== undefined) items.push({
            action,
            milestone,
            thresholdMinutes: value,
          });
          return items;
        }, []);
        results.push({ rowNumber, slaCode, thresholds: parsed });
      } catch (error) {
        results.push({ rowNumber, slaCode, thresholds: [], error: error instanceof Error ? error.message : String(error) });
      }
    }
    return results;
  }

  public static async exportPolicies(
    policies: readonly ISlaPolicyAdministrationRecord[],
  ): Promise<ISlaDatabaseExportArtifact> {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("SLA Definition");
    worksheet.columns = [
      { header: "Mã SLA", key: "code", width: 28 },
      { header: "Description", key: "description", width: 36 },
      { header: "Calendar ID", key: "calendarId", width: 14 },
      { header: "Response Minutes", key: "responseMinutes", width: 18 },
      { header: "Onsite Hours", key: "onsiteHours", width: 16 },
      { header: "Workaround Hours", key: "workaroundHours", width: 20 },
      { header: "Resolution Days", key: "resolutionDays", width: 18 },
      { header: "Effective From", key: "effectiveFrom", width: 24 },
      { header: "Effective To", key: "effectiveTo", width: 24 },
      { header: "Status", key: "status", width: 14 },
    ];
    worksheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    worksheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1769AA" } };
    policies.forEach((policy) => worksheet.addRow({
      code: policy.code,
      description: policy.description || "",
      calendarId: policy.businessCalendarId || "",
      responseMinutes: policy.responseMinutes,
      onsiteHours: policy.onsiteMinutes === undefined ? "" : policy.onsiteMinutes / 60,
      workaroundHours: policy.workaroundMinutes === undefined ? "" : policy.workaroundMinutes / 60,
      resolutionDays: policy.resolutionMinutes === undefined ? "" : policy.resolutionMinutes / (24 * 60),
      effectiveFrom: policy.effectiveFrom,
      effectiveTo: policy.effectiveTo || "",
      status: policy.status,
    }));
    const buffer = await workbook.xlsx.writeBuffer();
    return {
      fileName: `sla-definitions-${new Date().toISOString().slice(0, 10)}.xlsx`,
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      bytes: new Uint8Array(buffer as ArrayBuffer),
    };
  }

  public static async parseFile(
    file: File,
    options: ISlaDatabaseImportOptions,
  ): Promise<ISlaDatabaseImportRow[]> {
    if (!Number.isInteger(options.calendarId) || options.calendarId <= 0) {
      throw new Error("calendarId phải là ID SharePoint dương của Business Calendar.");
    }
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await file.arrayBuffer());
    const worksheet = workbook.getWorksheet(SHEET_NAME);
    if (!worksheet) throw new Error(`Không tìm thấy sheet '${SHEET_NAME}'.`);

    const headers = new Map<string, number>();
    const headerRow = worksheet.getRow(1);
    headerRow.eachCell({ includeEmpty: true }, (cell, columnNumber) => {
      const key = SlaDatabaseImportService.headerKey(cell.text || cell.value);
      if (key) headers.set(key, columnNumber);
    });
    const requiredHeaders = ["mãsla", "projectcode", "priority"];
    const missing = requiredHeaders.filter((key) => !headers.has(key));
    if (missing.length) throw new Error(`Thiếu cột bắt buộc trong sheet SLA: ${missing.join(", ")}.`);

    const results: ISlaDatabaseImportRow[] = [];
    for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber += 1) {
      const row = worksheet.getRow(rowNumber);
      if (row.cellCount === 0 || !SlaDatabaseImportService.text(row.getCell(headers.get("mãsla")!).value)) continue;
      const code = SlaDatabaseImportService.text(row.getCell(headers.get("mãsla")!).value).trim();
      const source = {
        projectCodes: SlaDatabaseImportService.text(row.getCell(headers.get("projectcode")!).value)
          .split(";").map((value) => value.trim()).filter(Boolean),
        priority: SlaDatabaseImportService.optionalText(row.getCell(headers.get("priority")!).value),
        weekendIncluded: SlaDatabaseImportService.cellText(row, headers.get("baogồmthứbảy,chủnhật")).toLowerCase() === "x",
        warningValues: {
          response: SlaDatabaseImportService.textByHeader(row, headers, "mứccảnhbáosla-respondphút"),
          l1: SlaDatabaseImportService.textByHeader(row, headers, "mứccảnhbáosla-l1day"),
          l2: SlaDatabaseImportService.textByHeader(row, headers, "mứccảnhbáosla-l2day"),
        },
      };
      try {
        if (!code) throw new Error("Mã SLA không được để trống.");
        const responseMinutes = SlaDatabaseImportService.requiredNumber(row, headers, "thờigianphảnhồiphút");
        const resolutionDays = SlaDatabaseImportService.duration(row, headers, "thờigianxửlýtriệtđểday", "day");
        const onsiteHours = SlaDatabaseImportService.duration(row, headers, "thờigianonsitetiếng", "hour");
        const workaroundHours = SlaDatabaseImportService.duration(row, headers, "thờigianxửlýtạmthờitiếng", "hour");
        const draft: ISlaPolicyDraftInput = {
          code,
          name: code,
          description: SlaDatabaseImportService.optionalText(SlaDatabaseImportService.cellValue(row, headers.get("description"))),
          calendarType: "BusinessHours",
          businessCalendarId: options.calendarId,
          responseMinutes,
          onsiteMinutes: onsiteHours === undefined ? undefined : onsiteHours * 60,
          workaroundMinutes: workaroundHours === undefined ? undefined : workaroundHours * 60,
          resolutionMinutes: resolutionDays === undefined ? undefined : resolutionDays * 24 * 60,
          effectiveFrom: options.effectiveFrom || DEFAULT_EFFECTIVE_FROM(),
          effectiveTo: options.effectiveTo,
          status: options.status || "Published",
        };
        results.push({ rowNumber, draft, source });
      } catch (error) {
        results.push({ rowNumber, source, error: error instanceof Error ? error.message : String(error) });
      }
    }
    return results;
  }

  private static duration(row: ExcelJSModule.Row, headers: Map<string, number>, key: string, defaultUnit: "day" | "hour"): number | undefined {
    const raw = SlaDatabaseImportService.optionalText(SlaDatabaseImportService.cellValue(row, headers.get(key)));
    if (!raw) return undefined;
    const match = raw.match(/^([0-9]+(?:\.[0-9]+)?)\s*(d|day|days|h|hour|hours)?$/i);
    if (!match) throw new Error(`Giá trị thời lượng '${raw}' không hợp lệ.`);
    const value = Number(match[1]);
    const unit = (match[2] || defaultUnit).toLowerCase();
    if (!Number.isFinite(value) || value <= 0) throw new Error(`Giá trị thời lượng '${raw}' phải lớn hơn 0.`);
    if (defaultUnit === "day") return unit.startsWith("h") ? value / 24 : value;
    return unit.startsWith("h") ? value : value * 24;
  }

  private static warningThreshold(
    row: ExcelJSModule.Row,
    column: number | undefined,
    defaultUnit: "minute" | "day",
  ): number | undefined {
    const raw = SlaDatabaseImportService.optionalText(SlaDatabaseImportService.cellValue(row, column));
    if (!raw) return undefined;
    const match = raw.match(/^([0-9]+(?:\.[0-9]+)?)\s*(m|min|minute|minutes|h|hour|hours|d|day|days)?$/i);
    if (!match) throw new Error(`Ngưỡng cảnh báo '${raw}' không hợp lệ.`);
    const value = Number(match[1]);
    const unit = (match[2] || defaultUnit).toLowerCase();
    if (!Number.isFinite(value) || value <= 0) throw new Error(`Ngưỡng cảnh báo '${raw}' phải lớn hơn 0.`);
    if (unit.startsWith("d")) return Math.round(value * 24 * 60);
    if (unit.startsWith("h")) return Math.round(value * 60);
    return Math.round(value);
  }

  private static requiredNumber(row: ExcelJSModule.Row, headers: Map<string, number>, key: string): number {
    const raw = SlaDatabaseImportService.optionalText(SlaDatabaseImportService.cellValue(row, headers.get(key)));
    const value = raw ? Number(raw) : NaN;
    if (!Number.isFinite(value) || value <= 0) throw new Error(`Cột '${key}' phải là số dương.`);
    return value;
  }

  private static textByHeader(row: ExcelJSModule.Row, headers: Map<string, number>, key: string): string {
    return SlaDatabaseImportService.cellText(row, headers.get(key));
  }

  private static cellValue(row: ExcelJSModule.Row, column?: number): CellValue {
    return column ? row.getCell(column).value : undefined;
  }

  private static cellText(row: ExcelJSModule.Row, column?: number): string {
    return SlaDatabaseImportService.text(SlaDatabaseImportService.cellValue(row, column));
  }

  private static text(value: CellValue): string {
    if (value && typeof value === "object" && "result" in value) return SlaDatabaseImportService.text(value.result as CellValue);
    return value === undefined || value === null ? "" : String(value).trim();
  }

  private static optionalText(value: CellValue): string | undefined {
    const text = SlaDatabaseImportService.text(value);
    return text || undefined;
  }

  private static headerKey(value: CellValue): string {
    return SlaDatabaseImportService.text(value).toLowerCase().replace(/\s+/g, "").replace(/[():]/g, "");
  }
}
