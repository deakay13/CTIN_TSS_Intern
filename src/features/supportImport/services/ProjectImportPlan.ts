import type { IParsedProjectRecord } from "./ProjectDataParser";
import type { IProjectDeviceAuditSharePointItem } from "../repositories/ProjectDeviceAuditRepository";
import type { IProjectImportComparisonRow, IProjectImportPlan, IProjectImportHeldRow } from "../models/IProjectImportComparison";
import { prepareProjectDeviceSource, isBlockingProjectDeviceSourceIssueCode } from "./ProjectDeviceSourcePolicy";
import { formatSourceRows } from "./ProjectImportMessages";
import { ProjectDataParser } from "./ProjectDataParser";

export function createProjectImportPlan(
  fullRecords: readonly IParsedProjectRecord[],
  comparisonRows: readonly IProjectImportComparisonRow[],
  auditIssues: readonly { code: string; message: string; sourceRows: number[]; }[],
  devices: readonly IProjectDeviceAuditSharePointItem[] = [],
): IProjectImportPlan {
  // Validate sourceRow IDs
  const sourceRowSet = new Set<number>();
  for (const record of fullRecords) {
    const row = record.sourceRow;
    if (typeof row !== "number" || row <= 0 || sourceRowSet.has(row)) {
      throw new Error("Lỗi dữ liệu: sourceRow không hợp lệ hoặc bị trùng lặp.");
    }
    sourceRowSet.add(row);
  }

  // 1. Prepare records on FULL set to canonicalize device fields
  const sourcePreparation = prepareProjectDeviceSource(fullRecords, devices);
  const preparedRecords = sourcePreparation.records;
  const sourcePrepIssues = sourcePreparation.issues;

  // Combine blocking audit issues with source prep issues and parser validation errors
  const blockingIssuesByRow = new Map<number, string[]>();

  const addRowError = (row: number, msg: string) => {
    const list = blockingIssuesByRow.get(row) || [];
    if (!list.includes(msg)) list.push(msg);
    blockingIssuesByRow.set(row, list);
  };

  auditIssues.forEach(issue => {
    if (isBlockingProjectDeviceSourceIssueCode(issue.code)) {
      issue.sourceRows.forEach(row => addRowError(row, issue.message));
    }
  });

  sourcePrepIssues.forEach(issue => {
    issue.sourceRows.forEach(row => addRowError(row, issue.message));
  });

  preparedRecords.forEach(record => {
    const parserErrors = ProjectDataParser.getValidationErrors(record);
    parserErrors.forEach(msg => addRowError(record.sourceRow || 0, msg));
  });

  // Group by project code
  const groups = new Map<string, {
    projectCode: string;
    rows: IProjectImportComparisonRow[];
    records: IParsedProjectRecord[];
    hasError: boolean;
    errorSourceRows: Set<number>;
    errorMessages: Set<string>;
  }>();

  const comparisonRowBySource = new Map<number, IProjectImportComparisonRow[]>();
  comparisonRows.forEach(cr => {
    const list = comparisonRowBySource.get(cr.sourceRow) || [];
    list.push(cr);
    comparisonRowBySource.set(cr.sourceRow, list);
  });

  const normalizeKey = (val: string) => (val || "").trim().toLowerCase();

  preparedRecords.forEach(record => {
    const sourceRow = record.sourceRow || 0;
    const projectCodeKey = normalizeKey(record.projectCode);
    const serialNumberKey = normalizeKey(record.serialNumber);

    const group = groups.get(projectCodeKey) || {
      projectCode: record.projectCode,
      rows: [],
      records: [],
      hasError: false,
      errorSourceRows: new Set<number>(),
      errorMessages: new Set<string>()
    };

    group.records.push(record);

    const matchRows = comparisonRowBySource.get(sourceRow) || [];
    
    // Check exactly one match per sourceRow
    if (matchRows.length !== 1) {
      group.hasError = true;
      group.errorSourceRows.add(sourceRow);
      group.errorMessages.add(`Lỗi hiển thị: Dòng ${sourceRow} thiếu kết quả đối soát.`);
    } else {
      const cr = matchRows[0];
      const previewProjectKey = normalizeKey(cr.projectCode);
      const previewSerialKey = normalizeKey(cr.serialNumber);

      if (previewProjectKey !== projectCodeKey || previewSerialKey !== serialNumberKey) {
        group.hasError = true;
        group.errorSourceRows.add(sourceRow);
        group.errorMessages.add(`Lỗi đối soát: Dữ liệu mã dự án hoặc số serial bị thay đổi.`);
      } else {
        group.rows.push(cr);
        if (cr.status === "invalid") {
          group.hasError = true;
          group.errorSourceRows.add(sourceRow);
          cr.messages.forEach(m => group.errorMessages.add(m));
        }
      }
    }

    const rowErrors = blockingIssuesByRow.get(sourceRow) || [];
    if (rowErrors.length > 0) {
      group.hasError = true;
      group.errorSourceRows.add(sourceRow);
      rowErrors.forEach(m => group.errorMessages.add(m));
    }

    if (!projectCodeKey) {
      group.hasError = true;
      group.errorSourceRows.add(sourceRow);
      group.errorMessages.add(`Excel, ${formatSourceRows([sourceRow])}: Mã dự án đang trống. Các dòng không có mã dự án không thể gom nhóm nên bị tạm giữ.`);
    }

    groups.set(projectCodeKey, group);
  });

  const eligibleRecords: IParsedProjectRecord[] = [];
  const heldRows: IProjectImportHeldRow[] = [];
  let eligibleProjectCount = 0;
  let heldProjectCount = 0;

  groups.forEach((group, key) => {
    if (group.hasError) {
      if (key) {
        heldProjectCount++;
      }
      
      const limitedErrorRows = Array.from(group.errorSourceRows).sort((a, b) => a - b);
      const rowRefs = formatSourceRows(limitedErrorRows.slice(0, 3));
      const suffix = limitedErrorRows.length > 3 ? ` và ${limitedErrorRows.length - 3} dòng khác` : "";
      const totalAffectedRows = limitedErrorRows.length;

      // Compute bounded cause summary ONCE per group and reuse across all sibling rows.
      // group.errorMessages is a Set so duplicates are already deduplicated.
      const allCauses = Array.from(group.errorMessages);
      const MAX_EXAMPLE_CHARS = 600;
      const cap = (s: string): string => s.length > MAX_EXAMPLE_CHARS ? s.slice(0, MAX_EXAMPLE_CHARS - 1) + "…" : s;
      let causeSummary: string;
      if (allCauses.length === 0) {
        causeSummary = "Tạm giữ toàn bộ dự án do lỗi chưa được ghi nhận chi tiết — vui lòng xem lại các dòng đã nêu.";
      } else {
        const examples = allCauses.slice(0, 2).map((c, i) => `${i + 1}. ${cap(c)}`).join("\n\n");
        const remainder = allCauses.length > 2 ? `\nCòn ${allCauses.length - 2} thông báo lỗi khác trong dự án. Mở các dòng lỗi đã nêu để xem chi tiết.` : "";
        causeSummary = `Một số lỗi cần xử lý:\n\n${examples}${remainder}`;
      }

      const siblingMessage = `Dòng đang xem chưa phát hiện lỗi chặn nhập.\nToàn bộ dự án ${group.projectCode} đang tạm giữ vì ${totalAffectedRows} dòng khác cần xử lý (${rowRefs}${suffix}).\n\n${causeSummary}`;

      group.records.forEach(record => {
        const sourceRow = record.sourceRow || 0;
        const projectCodeKey = normalizeKey(record.projectCode);
        const serialNumberKey = normalizeKey(record.serialNumber);
        const isRowError = group.errorSourceRows.has(sourceRow) || !key;
        let message = "";
        
        if (isRowError) {
          const rowErrors = new Set<string>();
          const matchRows = comparisonRowBySource.get(sourceRow) || [];
          if (matchRows.length === 1) {
             const cr = matchRows[0];
             const previewProjectKey = normalizeKey(cr.projectCode);
             const previewSerialKey = normalizeKey(cr.serialNumber);
             if (previewProjectKey !== projectCodeKey || previewSerialKey !== serialNumberKey) {
               rowErrors.add(`Lỗi đối soát: Dữ liệu mã dự án hoặc số serial bị thay đổi.`);
             } else if (cr.status === "invalid") {
               cr.messages.forEach(m => rowErrors.add(m));
             }
          } else if (matchRows.length !== 1) {
             rowErrors.add(`Lỗi hiển thị: Dòng ${sourceRow} thiếu kết quả đối soát.`);
          }
          (blockingIssuesByRow.get(sourceRow) || []).forEach(m => rowErrors.add(m));
          
          if (!key) {
            rowErrors.add(`Excel, ${formatSourceRows([sourceRow])}: Mã dự án đang trống. Các dòng không có mã dự án không thể gom nhóm nên bị tạm giữ.`);
          }
          message = Array.from(rowErrors).join(" ");
        } else {
          message = siblingMessage;
        }
        
        heldRows.push({
          sourceRow,
          message
        });
      });
    } else {
      eligibleProjectCount++;
      eligibleRecords.push(...group.records);
    }
  });

  return {
    eligibleRecords,
    heldRows: heldRows.sort((a, b) => a.sourceRow - b.sourceRow),
    eligibleProjectCount,
    heldProjectCount,
    comparisonRows
  };
}
