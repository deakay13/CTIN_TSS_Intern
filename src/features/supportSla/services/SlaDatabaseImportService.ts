import type * as ExcelJSModule from "exceljs";

const ExcelJS = require("exceljs/dist/exceljs.min.js") as typeof ExcelJSModule;

import type {
  ISlaAdministrationDataSource,
} from "../models/ISlaAdministrationDataSource";
import type {
  ISlaPolicyAdministrationRecord,
  ISlaPolicyDraftInput,
  ISlaWarningPolicyDefinition,
  SlaWarningAction,
  SlaWarningMilestone,
  SlaWarningNotificationChannel,
  SlaPolicyLifecycleStatus,
} from "../models/ISlaPolicyAdministration";
import type { ISlaProjectOption } from "../models/ISlaProjectCatalog";
import type { ISlaProjectSlaMapping } from "../models/ISlaMapping";
import type { TicketSeverity } from "@features/supportCore";
import { TICKET_SEVERITIES } from "@features/supportCore";
import { SLA_CALENDAR_DAY_MINUTES } from "./SlaDurationUnitPolicy";
import {
  getSlaExcelImportFields,
  inspectSlaExcelFile,
  resolveSlaExcelHeaders,
  type ISlaExcelInspection,
  type SlaExcelColumnMapping,
  type SlaExcelImportMode,
} from "./SlaExcelImportSchema";

const DEFAULT_EFFECTIVE_FROM = (): string => new Date().toISOString();

export interface ISlaDatabaseImportOptions {
  /** Fallback calendar for legacy imports without weekend routing. */
  calendarId?: number;
  weekendCalendarId?: number;
  businessHoursCalendarId?: number;
  projects?: readonly ISlaProjectOption[];
  existingMappings?: readonly ISlaProjectSlaMapping[];
  effectiveFrom?: string;
  effectiveTo?: string;
  status?: SlaPolicyLifecycleStatus;
  /** When true, existing SLA codes are reported as skipped instead of failing. */
  skipExisting?: boolean;
  columnMapping?: SlaExcelColumnMapping;
  selectedRowNumbers?: readonly number[];
  selectedRowKeys?: readonly string[];
}

export interface ISlaDatabaseImportRow {
  key: string;
  sheetName: string;
  rowNumber: number;
  draft?: ISlaPolicyDraftInput;
  source: {
    projectCodes: string[];
    priority?: string;
    severity?: TicketSeverity;
    weekendIncluded: boolean;
    warningValues: Record<string, string>;
  };
  error?: string;
}

export interface ISlaDatabaseImportResult {
  totalRows: number;
  imported: readonly ISlaPolicyAdministrationRecord[];
  updated: readonly ISlaPolicyAdministrationRecord[];
  skipped: readonly { rowNumber: number; code: string; reason: string }[];
  invalid: readonly ISlaDatabaseImportRow[];
  ignoredSourceColumns: readonly string[];
  importedMappings: readonly ISlaProjectSlaMapping[];
}

export interface ISlaDatabaseExportArtifact {
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
}

export interface ISlaWarningImportOptions {
  policies: readonly ISlaPolicyAdministrationRecord[];
  existingWarnings?: readonly ISlaWarningPolicyDefinition[];
  notificationChannels?: readonly SlaWarningNotificationChannel[];
  skipExisting?: boolean;
  columnMapping?: SlaExcelColumnMapping;
  selectedWarningKeys?: readonly string[];
}

export interface ISlaWarningImportResult {
  totalRows: number;
  imported: readonly ISlaWarningPolicyDefinition[];
  skipped: readonly { rowNumber: number; slaCode: string; reason: string }[];
  invalid: readonly { rowNumber: number; slaCode: string; error: string }[];
}

export interface IParsedWarningRow {
  key: string;
  sheetName: string;
  rowNumber: number;
  slaCode: string;
  thresholds: readonly {
    action: SlaWarningAction;
    milestone: SlaWarningMilestone;
    thresholdMinutes: number;
  }[];
  error?: string;
}

export interface ISlaDefinitionImportPreviewRow {
  key: string;
  sheetName: string;
  rowNumber: number;
  code: string;
  projectCodes: readonly string[];
  severity?: string;
  responseMinutes?: number;
  resolutionMinutes?: number;
  outcome: "Create" | "Existing" | "Invalid";
  errors: readonly string[];
  warnings: readonly string[];
}

export interface ISlaWarningImportPreviewRow {
  key: string;
  sheetName: string;
  rowNumber: number;
  slaCode: string;
  action?: SlaWarningAction;
  milestone?: SlaWarningMilestone;
  thresholdMinutes?: number;
  outcome: "Create" | "Existing" | "Invalid";
  errors: readonly string[];
}

type CellValue = ExcelJSModule.Cell["value"];

/**
 * Imports SLA rows from matching worksheets into the same contract used by SlaDefinitionFlow.
 * SLA definitions and project mappings are imported together. Warning policies
 * remain a separate import because they belong to TSS_SLAWarnings and require
 * recipient/channel configuration that is not represented by the SLA row.
 */
export default class SlaDatabaseImportService {
  public constructor(private readonly dataSource: ISlaAdministrationDataSource) {}

  public static inspectFile(file: File, mode: SlaExcelImportMode): Promise<ISlaExcelInspection> {
    return inspectSlaExcelFile(file, mode);
  }

  public static async createImportTemplate(mode: SlaExcelImportMode): Promise<ISlaDatabaseExportArtifact> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "CTIN TSS";
    workbook.created = new Date();

    const fields = getSlaExcelImportFields(mode);
    const worksheet = workbook.addWorksheet(mode === "warnings" ? "Chính sách cảnh báo" : "Chính sách SLA");
    worksheet.columns = fields.map((field) => ({
      header: field.label,
      key: field.key,
      width: Math.max(18, Math.min(36, field.label.length + 5)),
    }));
    worksheet.views = [{ state: "frozen", ySplit: 1 }];
    worksheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: fields.length } };

    const header = worksheet.getRow(1);
    header.height = 30;
    header.font = { bold: true, color: { argb: "FFFFFFFF" } };
    header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1769AA" } };
    header.alignment = { vertical: "middle", wrapText: true };
    header.eachCell((cell, columnNumber) => {
      const field = fields[columnNumber - 1];
      cell.note = field.required
        ? "Bắt buộc nhập. Không đổi tên hoặc xóa cột này."
        : "Không bắt buộc. Không đổi tên hoặc xóa cột này.";
    });

    for (let rowNumber = 2; rowNumber <= 501; rowNumber += 1) {
      const row = worksheet.getRow(rowNumber);
      row.height = 22;
      if (mode === "definitions") {
        row.getCell(4).dataValidation = { type: "list", allowBlank: false, formulae: ['"Critical,High,Medium,Low"'] };
        row.getCell(5).dataValidation = { type: "list", allowBlank: true, formulae: ['"Có,Không"'] };
      }
    }

    const buffer = await workbook.xlsx.writeBuffer();
    return {
      fileName: mode === "warnings" ? "mau-import-chinh-sach-canh-bao.xlsx" : "mau-import-chinh-sach-sla.xlsx",
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      bytes: new Uint8Array(buffer as ArrayBuffer),
    };
  }

  public async previewDefinitions(
    file: File,
    options: ISlaDatabaseImportOptions,
  ): Promise<readonly ISlaDefinitionImportPreviewRow[]> {
    const rows = await SlaDatabaseImportService.parseFile(file, options);
    const existingPolicies = await this.dataSource.loadPolicies();
    const existingCodes = new Set(existingPolicies.map((item) => SlaDatabaseImportService.slaCodeKey(item.code)));
    return rows.map((row) => {
      const errors = row.error ? [row.error] : [];
      const warnings: string[] = [];
      if (row.source.projectCodes.length && !row.source.severity) {
        warnings.push("Không xác định được Severity/Priority; SLA vẫn được nhập nhưng liên kết dự án sẽ bị bỏ qua.");
      }
      row.source.projectCodes.forEach((rawCode) => {
        const normalized = SlaDatabaseImportService.normalizeProjectCode(rawCode);
        if (!options.projects?.some((project) =>
          SlaDatabaseImportService.normalizeProjectCode(project.code) === normalized)) {
          warnings.push(`Không tìm thấy dự án có mã '${rawCode}'; SLA vẫn được nhập nhưng liên kết này sẽ bị bỏ qua.`);
        }
      });
      const code = row.draft?.code || "";
      return {
        key: row.key,
        sheetName: row.sheetName,
        rowNumber: row.rowNumber,
        code,
        projectCodes: row.source.projectCodes,
        severity: row.source.severity || row.source.priority,
        responseMinutes: row.draft?.responseMinutes,
        resolutionMinutes: row.draft?.resolutionMinutes,
        outcome: errors.length ? "Invalid" : existingCodes.has(SlaDatabaseImportService.slaCodeKey(code)) ? "Existing" : "Create",
        errors,
        warnings,
      };
    });
  }

  public async previewWarnings(
    file: File,
    options: ISlaWarningImportOptions,
  ): Promise<readonly ISlaWarningImportPreviewRow[]> {
    const rows = await SlaDatabaseImportService.parseWarningFile(file, options.columnMapping);
    const policyByCode = new Map(options.policies.map((policy) => [SlaDatabaseImportService.slaCodeKey(policy.code), policy]));
    const existingKeys = new Set((options.existingWarnings || []).map((warning) =>
      [warning.slaDefinitionId, warning.milestone, warning.thresholdMinutes, warning.action].join(":")));
    const result: ISlaWarningImportPreviewRow[] = [];
    rows.forEach((row) => {
      const policy = policyByCode.get(SlaDatabaseImportService.slaCodeKey(row.slaCode));
      const rowErrors = row.error ? [row.error] : !policy ? ["Không tìm thấy SLA Definition tương ứng."] : [];
      if (!row.thresholds.length) {
        result.push({
          key: `${row.key}:empty`, sheetName: row.sheetName, rowNumber: row.rowNumber, slaCode: row.slaCode,
          outcome: "Invalid", errors: rowErrors.length ? rowErrors : ["Dòng không có ngưỡng cảnh báo."],
        });
        return;
      }
      row.thresholds.forEach((threshold) => {
        const duplicateKey = policy
          ? [policy.id, threshold.milestone, threshold.thresholdMinutes, threshold.action].join(":")
          : "";
        result.push({
          key: `${row.key}:${threshold.action}`,
          sheetName: row.sheetName,
          rowNumber: row.rowNumber,
          slaCode: row.slaCode,
          action: threshold.action,
          milestone: threshold.milestone,
          thresholdMinutes: threshold.thresholdMinutes,
          outcome: rowErrors.length ? "Invalid" : existingKeys.has(duplicateKey) ? "Existing" : "Create",
          errors: rowErrors,
        });
      });
    });
    return result;
  }

  public async importFile(
    file: File,
    options: ISlaDatabaseImportOptions,
  ): Promise<ISlaDatabaseImportResult> {
    const rows = await SlaDatabaseImportService.parseFile(file, options);
    const imported: ISlaPolicyAdministrationRecord[] = [];
    const updated: ISlaPolicyAdministrationRecord[] = [];
    const importedMappings: ISlaProjectSlaMapping[] = [];
    const invalid = rows.filter((row) => row.error);
    const skipped: { rowNumber: number; code: string; reason: string }[] = [];
    const existingPolicies = options.skipExisting ? await this.dataSource.loadPolicies() : [];
    const existingCodes = options.skipExisting
      ? new Set(existingPolicies.map((item) => SlaDatabaseImportService.slaCodeKey(item.code)))
      : new Set<string>();

    for (const row of rows) {
      if (!row.draft || row.error) continue;
      if (options.selectedRowKeys && options.selectedRowKeys.indexOf(row.key) < 0) continue;
      if (options.selectedRowNumbers && options.selectedRowNumbers.indexOf(row.rowNumber) < 0) continue;
      const code = row.draft.code;
      const codeKey = SlaDatabaseImportService.slaCodeKey(code);
      if (existingCodes.has(codeKey)) {
        const existing = existingPolicies.find((item) => SlaDatabaseImportService.slaCodeKey(item.code) === codeKey);
        let policyForMapping = existing;
        if (existing && row.source.severity && !existing.severity && this.dataSource.updatePolicySeverity) {
          policyForMapping = await this.dataSource.updatePolicySeverity(existing, row.source.severity);
          updated.push(policyForMapping);
        } else {
          skipped.push({ rowNumber: row.rowNumber, code, reason: "SLA code đã tồn tại." });
        }
        if (policyForMapping) {
          await this.saveProjectMappings(row, policyForMapping, options, importedMappings, invalid);
        }
        continue;
      }
      const saved = await this.dataSource.publishPolicyCommand({
        intent: "CreateNewCode",
        draft: row.draft,
      });
      imported.push(saved);
      existingCodes.add(codeKey);
      await this.saveProjectMappings(row, saved, options, importedMappings, invalid);
    }

    return {
      totalRows: rows.length,
      imported,
      updated,
      skipped,
      invalid,
      ignoredSourceColumns: [
        "Project Code → TSS_ProjectSLAMappings nếu không tìm thấy Project/Severity tương ứng",
        "Mức cảnh báo SLA-* → TSS_SLAWarnings",
        "Bao gồm thứ bảy, chủ nhật → cấu hình Business Calendar",
      ],
      importedMappings,
    };
  }

  private async saveProjectMappings(
    row: ISlaDatabaseImportRow,
    policy: ISlaPolicyAdministrationRecord,
    options: ISlaDatabaseImportOptions,
    importedMappings: ISlaProjectSlaMapping[],
    invalid: ISlaDatabaseImportRow[],
  ): Promise<void> {
    if (!row.source.severity || !options.projects?.length) return;
    const mappingPriority = 1;
    for (const rawProjectCode of row.source.projectCodes) {
      const projectCode = SlaDatabaseImportService.normalizeProjectCode(rawProjectCode);
      const project = options.projects.find((item) =>
        SlaDatabaseImportService.normalizeProjectCode(item.code) === projectCode);
      if (!project) {
        invalid.push({
          ...row,
          error: `Không tìm thấy dự án có mã '${rawProjectCode}'.`,
        });
        continue;
      }
      const duplicate = options.existingMappings?.some((mapping) =>
        mapping.projectId === project.id &&
        mapping.severity === row.source.severity &&
        mapping.priority === mappingPriority &&
        mapping.slaDefinitionId === policy.id,
      ) || importedMappings.some((mapping) =>
        mapping.projectId === project.id &&
        mapping.severity === row.source.severity &&
        mapping.priority === mappingPriority &&
        mapping.slaDefinitionId === policy.id,
      );
      if (duplicate) continue;
      try {
        importedMappings.push(await this.dataSource.saveMapping({
          id: 0,
          projectId: project.id,
          projectCode: project.code,
          severity: row.source.severity,
          slaDefinitionId: policy.id,
          priority: mappingPriority,
          effectiveFrom: (options.effectiveFrom || DEFAULT_EFFECTIVE_FROM()).slice(0, 10),
          effectiveTo: options.effectiveTo,
        }));
      } catch (error) {
        invalid.push({
          ...row,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  public async importWarnings(
    file: File,
    options: ISlaWarningImportOptions,
  ): Promise<ISlaWarningImportResult> {
    const rows = await SlaDatabaseImportService.parseWarningFile(file, options.columnMapping);
    const policyByCode = new Map(options.policies.map((policy) => [SlaDatabaseImportService.slaCodeKey(policy.code), policy]));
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
      const policy = policyByCode.get(SlaDatabaseImportService.slaCodeKey(row.slaCode));
      if (!policy) {
        invalid.push({ rowNumber: row.rowNumber, slaCode: row.slaCode, error: "Không tìm thấy SLA Definition tương ứng." });
        continue;
      }
      if (!row.thresholds.length) {
        skipped.push({ rowNumber: row.rowNumber, slaCode: row.slaCode, reason: "Dòng không có ngưỡng cảnh báo." });
        continue;
      }
      for (const threshold of row.thresholds) {
        const selectionKey = `${row.key}:${threshold.action}`;
        if (options.selectedWarningKeys && options.selectedWarningKeys.indexOf(selectionKey) < 0) continue;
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
            recipientTargets: threshold.action === "Leadership"
              ? ["Assignee", "TeamLead", "Leadership"]
              : threshold.action === "Warn"
                ? ["Assignee"]
                : ["Assignee", "TeamLead"],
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

  public static async parseWarningFile(
    file: File,
    columnMapping?: SlaExcelColumnMapping,
  ): Promise<IParsedWarningRow[]> {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await file.arrayBuffer());
    const worksheets = SlaDatabaseImportService.resolveWorksheets(workbook, ["mãsla"], columnMapping);
    const results: IParsedWarningRow[] = [];
    for (const { worksheet, headers, multiSheet } of worksheets) {
      const codeColumn = headers.get("mãsla")!;
      for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber += 1) {
        const row = worksheet.getRow(rowNumber);
        if (!SlaDatabaseImportService.hasMappedData(row, headers)) continue;
        const slaCode = SlaDatabaseImportService.cellText(row, codeColumn).trim();
        const key = multiSheet ? `${worksheet.name}:${rowNumber}` : String(rowNumber);
        if (!slaCode) {
          results.push({ key, sheetName: worksheet.name, rowNumber, slaCode: "", thresholds: [], error: "Mã SLA không được để trống." });
          continue;
        }
        try {
          const thresholds = [
            ["mứccảnhbáosla-respondphút", "Warn", "Response", "minute"],
            ["mứccảnhbáosla-l1day", "L1", "Resolution", "day"],
            ["mứccảnhbáosla-l2day", "L2", "Resolution", "day"],
            ["mứccảnhbáosla-l3day", "L3", "Resolution", "day"],
            ["mứccảnhbáosla-leaderday", "Leadership", "Resolution", "day"],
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
          results.push({ key, sheetName: worksheet.name, rowNumber, slaCode, thresholds: parsed });
        } catch (error) {
          results.push({ key, sheetName: worksheet.name, rowNumber, slaCode, thresholds: [], error: error instanceof Error ? error.message : String(error) });
        }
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
    if (![options.calendarId, options.weekendCalendarId, options.businessHoursCalendarId]
      .some((value) => Number.isInteger(value) && (value as number) > 0)) {
      throw new Error("Cần cấu hình ít nhất một Business Calendar hợp lệ.");
    }
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await file.arrayBuffer());
    const requiredHeaders = ["mãsla", "projectcode", "priority"];
    const worksheets = SlaDatabaseImportService.resolveWorksheets(workbook, requiredHeaders, options.columnMapping);

    const results: ISlaDatabaseImportRow[] = [];
    for (const { worksheet, headers, multiSheet } of worksheets) {
      for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber += 1) {
        const row = worksheet.getRow(rowNumber);
        if (!SlaDatabaseImportService.hasMappedData(row, headers)) continue;
        const key = multiSheet ? `${worksheet.name}:${rowNumber}` : String(rowNumber);
        const code = SlaDatabaseImportService.text(row.getCell(headers.get("mãsla")!).value).trim();
        const priority = SlaDatabaseImportService.optionalText(row.getCell(headers.get("priority")!).value);
        const source = {
          projectCodes: SlaDatabaseImportService.text(row.getCell(headers.get("projectcode")!).value)
            .split(/[;；,\n]/).map((value) => SlaDatabaseImportService.normalizeProjectCode(value)).filter(Boolean),
          priority,
          severity: SlaDatabaseImportService.parseSeverity(
            SlaDatabaseImportService.cellText(row, headers.get("severity") || headers.get("mứcdộ")) || priority || "",
          ),
          weekendIncluded: ["x", "✓", "yes", "true", "1", "y", "có", "co"].indexOf(
            SlaDatabaseImportService.cellText(row, headers.get("baogồmthứbảy,chủnhật")).toLowerCase(),
          ) >= 0,
          warningValues: {
            response: SlaDatabaseImportService.textByHeader(row, headers, "mứccảnhbáosla-respondphút"),
            l1: SlaDatabaseImportService.textByHeader(row, headers, "mứccảnhbáosla-l1day"),
            l2: SlaDatabaseImportService.textByHeader(row, headers, "mứccảnhbáosla-l2day"),
          },
        };
        try {
          if (!code) throw new Error("Mã SLA không được để trống.");
          const responseMinutes = SlaDatabaseImportService.requiredNumber(row, headers, "thờigianphảnhồiphút");
          const resolutionMinutes = SlaDatabaseImportService.durationMinutes(row, headers, "thờigianxửlýtriệtđểday", "day");
          const onsiteMinutes = SlaDatabaseImportService.durationMinutes(row, headers, "thờigianonsitetiếng", "hour");
          const workaroundMinutes = SlaDatabaseImportService.durationMinutes(row, headers, "thờigianxửlýtạmthờitiếng", "hour");
          const calendarId = source.weekendIncluded
            ? options.weekendCalendarId || options.calendarId
            : options.businessHoursCalendarId || options.calendarId;
          if (!calendarId || calendarId <= 0) {
            throw new Error(source.weekendIncluded
              ? "Chưa cấu hình lịch 24/7 cho dòng có đánh dấu cuối tuần."
              : "Chưa cấu hình lịch bảo hành bình thường cho dòng không đánh dấu cuối tuần.");
          }
          const draft: ISlaPolicyDraftInput = {
            code,
            name: code,
            description: SlaDatabaseImportService.optionalText(SlaDatabaseImportService.cellValue(row, headers.get("description"))),
            severity: source.severity || source.priority,
            calendarType: "BusinessHours",
            businessCalendarId: calendarId,
            responseMinutes,
            onsiteMinutes,
            workaroundMinutes,
            resolutionMinutes,
            effectiveFrom: options.effectiveFrom || DEFAULT_EFFECTIVE_FROM(),
            effectiveTo: options.effectiveTo,
            status: options.status || "Published",
          };
          results.push({ key, sheetName: worksheet.name, rowNumber, draft, source });
        } catch (error) {
          results.push({ key, sheetName: worksheet.name, rowNumber, source, error: error instanceof Error ? error.message : String(error) });
        }
      }
    }
    return results;
  }

  private static resolveWorksheets(
    workbook: ExcelJSModule.Workbook,
    requiredHeaders: readonly string[],
    columnMapping?: SlaExcelColumnMapping,
  ): Array<{ worksheet: ExcelJSModule.Worksheet; headers: Map<string, number>; multiSheet: boolean }> {
    const matches = workbook.worksheets.reduce<Array<{
      worksheet: ExcelJSModule.Worksheet;
      headers: Map<string, number>;
    }>>((items, worksheet) => {
      const headers = resolveSlaExcelHeaders(worksheet, columnMapping);
      const hasRequiredHeaders = requiredHeaders.every((key) => {
        const column = headers.get(key);
        return Boolean(column && SlaDatabaseImportService.cellText(worksheet.getRow(1), column));
      });
      if (hasRequiredHeaders) items.push({ worksheet, headers });
      return items;
    }, []);
    if (!matches.length) {
      throw new Error(`Không tìm thấy sheet nào có đủ cột bắt buộc: ${requiredHeaders.join(", ")}.`);
    }
    return matches.map((item) => ({ ...item, multiSheet: matches.length > 1 }));
  }

  private static durationMinutes(
    row: ExcelJSModule.Row,
    headers: Map<string, number>,
    key: string,
    defaultUnit: "day" | "hour",
  ): number | undefined {
    const raw = SlaDatabaseImportService.optionalText(SlaDatabaseImportService.cellValue(row, headers.get(key)));
    if (!raw) return undefined;
    const match = raw.match(/^([0-9]+(?:[.,][0-9]+)?)\s*(m|min|minute|minutes|phút|phut|d|day|days|ngày|ngay|h|hour|hours|giờ|gio)?$/i);
    if (!match) throw new Error(`Giá trị thời lượng '${raw}' không hợp lệ.`);
    const value = Number(match[1].replace(",", "."));
    const unit = (match[2] || defaultUnit).toLowerCase();
    if (!Number.isFinite(value) || value <= 0) throw new Error(`Giá trị thời lượng '${raw}' phải lớn hơn 0.`);
    if (unit.startsWith("m") || unit.startsWith("ph")) return Math.round(value);
    if (unit.startsWith("h") || unit.startsWith("gi")) return Math.round(value * 60);
    return Math.round(value * (defaultUnit === "day" ? SLA_CALENDAR_DAY_MINUTES : 24 * 60));
  }

  private static warningThreshold(
    row: ExcelJSModule.Row,
    column: number | undefined,
    defaultUnit: "minute" | "day",
  ): number | undefined {
    const raw = SlaDatabaseImportService.optionalText(SlaDatabaseImportService.cellValue(row, column));
    if (!raw) return undefined;
    const match = raw.match(/^([0-9]+(?:[.,][0-9]+)?)\s*(m|min|minute|minutes|phút|phut|h|hour|hours|giờ|gio|d|day|days|ngày|ngay)?$/i);
    if (!match) throw new Error(`Ngưỡng cảnh báo '${raw}' không hợp lệ.`);
    const value = Number(match[1].replace(",", "."));
    const unit = (match[2] || defaultUnit).toLowerCase();
    if (!Number.isFinite(value) || value <= 0) throw new Error(`Ngưỡng cảnh báo '${raw}' phải lớn hơn 0.`);
    if (unit.startsWith("d") || unit.startsWith("ng")) return Math.round(value * 24 * 60);
    if (unit.startsWith("h") || unit.startsWith("gi")) return Math.round(value * 60);
    return Math.round(value);
  }

  private static requiredNumber(row: ExcelJSModule.Row, headers: Map<string, number>, key: string): number {
    const raw = SlaDatabaseImportService.optionalText(SlaDatabaseImportService.cellValue(row, headers.get(key)));
    const match = raw?.match(/^([0-9]+(?:[.,][0-9]+)?)\s*(m|min|minute|minutes|phút|phut)?$/i);
    const value = match ? Number(match[1].replace(",", ".")) : NaN;
    if (!Number.isFinite(value) || value <= 0) throw new Error(`Cột '${key}' phải là số dương.`);
    return value;
  }

  private static parseSeverity(value: string): TicketSeverity | undefined {
    const normalized = value.trim().toLowerCase().replace(/\s+/g, " ");
    return TICKET_SEVERITIES.find((severity) =>
      severity.toLowerCase().replace(/\s+/g, " ") === normalized);
  }

  private static normalizeProjectCode(value: string): string {
    return value.replace(/[\u00a0\u200B]/g, " ").trim().replace(/\s+/g, "").toLowerCase();
  }

  private static slaCodeKey(value: string): string {
    return value.replace(/[\u00a0\u200B\uFEFF]/g, " ").trim().replace(/\s+/g, " ").toLowerCase();
  }

  private static hasMappedData(row: ExcelJSModule.Row, headers: Map<string, number>): boolean {
    return Array.from(headers.values()).some((column) => Boolean(SlaDatabaseImportService.cellText(row, column)));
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

}
