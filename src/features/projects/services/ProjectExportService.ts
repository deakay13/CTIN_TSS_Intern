import * as ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import { IProject } from "../models/IProject";
import { formatProjectPerson } from "../utils/projectPeople";
import { removeVietnameseTones } from "@core/helper";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import WorklogRepository from "@features/reports/repositories/WorklogRepository";
import { getWeekRange } from "@features/reports/services/WeekHelper";
import { IWorklog } from "@features/reports/models/IWorklog";
import DepartmentRepository from "@core/repositories/DepartmentRepository";
import { SRMRole } from "@core/repositories/DepartmentRepository";
import ProjectRepository from "../repositories/ProjectRepository";
import ProjectService from "./ProjectService";

// Helper function to resolve employee full name based on employee list
function matchEmployeeName(empCode: string, employees: { email: string; name: string }[]): string | null {
  const cleanCode = removeVietnameseTones(empCode || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!cleanCode) return null;

  const matchByPrefix = employees.find(e => {
    const prefix = e.email.split("@")[0].toLowerCase().replace(/[^a-z0-9]/g, "");
    return prefix === cleanCode;
  });
  if (matchByPrefix) return matchByPrefix.name;

  const codeWithoutTrailingDigits = cleanCode.replace(/\d+$/, "");
  if (codeWithoutTrailingDigits && codeWithoutTrailingDigits !== cleanCode) {
    const matchByStripped = employees.find(e => {
      const prefix = e.email.split("@")[0].toLowerCase().replace(/[^a-z0-9]/g, "");
      return prefix === codeWithoutTrailingDigits;
    });
    if (matchByStripped) return matchByStripped.name;
  }

  const matchByName = employees.find(e => {
    const cleanName = removeVietnameseTones(e.name).toLowerCase().replace(/[^a-z0-9]/g, "");
    return cleanName === cleanCode;
  });
  if (matchByName) return matchByName.name;

  return null;
}

function getISOWeekNumber(d: Date): number {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

// ── Types ──
interface ITimeColumn {
  key: string;
  label: string;
  match: (w: IWorklog) => boolean;
}

const thinBorder: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFE5E7EB" } },
  bottom: { style: "thin", color: { argb: "FFE5E7EB" } },
  left: { style: "thin", color: { argb: "FFE5E7EB" } },
  right: { style: "thin", color: { argb: "FFE5E7EB" } },
};

export default class ProjectExportService {
  
  // ── 1. Export standard projects list ──
  public static async exportProjects(
    projects: IProject[],
    employees: { email: string; name: string }[],
    filterInfo: {
      timeFilterMode: string;
      currentYear: number;
      currentMonth?: number;
      currentQuarter?: number;
      currentWeek?: number;
      activeFiltersCount: number;
    },
    context: WebPartContext,
    selectedEmployeeEmails?: string[],
    selectedDepartmentCodes?: string[]
  ): Promise<void> {
    if (selectedDepartmentCodes && selectedDepartmentCodes.length > 0) {
      const deptRepo = new DepartmentRepository(context);
      const allDeptEmails = new Set<string>();
      for (const code of selectedDepartmentCodes) {
        const emails = await deptRepo.getEmailsByDeptCode(code);
        emails.forEach(e => allDeptEmails.add(e.toLowerCase()));
      }
      projects = projects.filter(p => {
        const isLeader = p.leaderEmail && allDeptEmails.has(p.leaderEmail.toLowerCase());
        const isMember = (p.memberEmails || []).some(m => allDeptEmails.has(m.toLowerCase()));
        const isAm = p.am && (allDeptEmails.has(p.am.toLowerCase()) || allDeptEmails.has(matchEmployeeName(p.am, employees)?.toLowerCase() || ""));
        return isLeader || isMember || isAm;
      });
    }

    if (selectedEmployeeEmails && selectedEmployeeEmails.length > 0) {
      const emailLowers = new Set(selectedEmployeeEmails.map(e => e.toLowerCase()));
      projects = projects.filter(p => {
        const isLeader = p.leaderEmail && emailLowers.has(p.leaderEmail.toLowerCase());
        const isMember = (p.memberEmails || []).some(m => emailLowers.has(m.toLowerCase()));
        const isAm = p.am && (emailLowers.has(p.am.toLowerCase()) || emailLowers.has(matchEmployeeName(p.am, employees)?.toLowerCase() || ""));
        return isLeader || isMember || isAm;
      });
    }

    const wb = new ExcelJS.Workbook();
    wb.creator = "CTIN SRM";
    wb.created = new Date();

    const sheet = wb.addWorksheet("Danh sách dự án");
    sheet.views = [{ showGridLines: true }];

    // Company header
    sheet.getCell("A1").value = "CÔNG TY CỔ PHẦN VIỄN THÔNG - TIN HỌC BƯU ĐIỆN";
    sheet.getCell("A1").font = { bold: true, size: 9, color: { argb: "FF4B5563" } };
    sheet.getCell("A2").value = "TRUNG TÂM TƯ VẤN GIẢI PHÁP";
    sheet.getCell("A2").font = { bold: true, size: 9, color: { argb: "FF006AAD" } };

    // Title
    sheet.mergeCells("D4:H4");
    const titleCell = sheet.getCell("D4");
    titleCell.value = "DANH SÁCH TỔNG HỢP DỰ ÁN";
    titleCell.font = { bold: true, size: 16, color: { argb: "FF006AAD" } };
    titleCell.alignment = { horizontal: "center", vertical: "middle" };
    sheet.getRow(4).height = 28;

    // Subtitle
    sheet.mergeCells("D5:H5");
    const subtitleCell = sheet.getCell("D5");
    let timeLabel = this.getTimeLabel(filterInfo);
    const activeFiltersText = filterInfo.activeFiltersCount > 0 ? ` Có áp dụng bộ lọc phụ (${filterInfo.activeFiltersCount})` : "";
    subtitleCell.value = `Bộ lọc thời gian: ${timeLabel} | Tổng số dự án: ${projects.length} |${activeFiltersText}`;
    subtitleCell.font = { italic: true, size: 9.5, color: { argb: "FF6B7280" } };
    subtitleCell.alignment = { horizontal: "center", vertical: "middle" };
    sheet.getRow(5).height = 18;

    // Export date
    sheet.mergeCells("D6:H6");
    const dateCell = sheet.getCell("D6");
    const now = new Date();
    const formattedDate = `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    dateCell.value = `Ngày xuất báo cáo: ${formattedDate}`;
    dateCell.font = { italic: true, size: 9, color: { argb: "FF9CA3AF" } };
    dateCell.alignment = { horizontal: "center", vertical: "middle" };
    sheet.getRow(6).height = 16;

    sheet.getRow(7).height = 10;

    // Column definition
    sheet.columns = [
      { key: "stt", width: 8 },
      { key: "code", width: 20 },
      { key: "title", width: 35 },
      { key: "description", width: 45 },
      { key: "startDate", width: 14 },
      { key: "milestone", width: 18 },
      { key: "status", width: 18 },
      { key: "budget", width: 18 },
      { key: "customer", width: 25 },
      { key: "bu", width: 10 },
      { key: "am", width: 22 },
      { key: "leader", width: 22 },
      { key: "members", width: 35 },
    ];

    // Headers in row 8
    const headerRow = sheet.getRow(8);
    headerRow.height = 30;
    headerRow.values = [
      "STT", "Mã dự án", "Tên dự án", "Mô tả dự án", "Bắt đầu", "Giai đoạn", 
      "Kết quả dự án", "Ngân sách", "Khách hàng", "BU", "AM", "Phụ trách", "Thành viên"
    ];

    for (let i = 1; i <= 13; i++) {
      const cell = headerRow.getCell(i);
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF006AAD" },
      };
      cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10.5, name: "Segoe UI" };
      cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
      cell.border = {
        top: { style: "thin", color: { argb: "FFD1D5DB" } },
        bottom: { style: "medium", color: { argb: "FF1F2937" } },
        left: { style: "thin", color: { argb: "FFD1D5DB" } },
        right: { style: "thin", color: { argb: "FFD1D5DB" } },
      };
    }

    // Populate data
    projects.forEach((p, idx) => {
      const amName = matchEmployeeName(p.am, employees) || formatProjectPerson(p.am) || p.am || "—";
      const leaderName = matchEmployeeName(p.leaderEmail || "", employees) || p.leaderName || "—";
      const membersText = (p.memberNames || []).join(", ") || "—";
      const startDateText = p.startDate ? new Date(p.startDate).toLocaleDateString("vi-VN") : "—";
      const projectCode = p.projectCode || p.internalCode || "—";

      const row = sheet.addRow({
        stt: idx + 1,
        code: projectCode,
        title: p.title,
        description: p.description || "—",
        startDate: startDateText,
        milestone: p.milestoneTitle || "—",
        status: p.statusTitle || "—",
        budget: typeof p.budget === "number" ? p.budget : 0,
        customer: p.customer || "—",
        bu: p.businessUnitCode || "—",
        am: amName,
        leader: leaderName,
        members: membersText,
      });

      row.height = 24;

      const isEvenRow = idx % 2 === 1;
      const rowBgColor = isEvenRow ? "FFF8FAFC" : "FFFFFFFF";

      row.eachCell((cell, colNumber) => {
        cell.font = { size: 10, name: "Segoe UI" };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: rowBgColor },
        };
        cell.border = thinBorder;

        if (colNumber === 1 || colNumber === 5 || colNumber === 10) {
          cell.alignment = { horizontal: "center", vertical: "middle" };
        } else if (colNumber === 8) {
          cell.alignment = { horizontal: "right", vertical: "middle" };
          cell.numFmt = "#,##0";
        } else {
          cell.alignment = { horizontal: "left", vertical: "middle", wrapText: true };
        }
      });
    });

    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    
    const timeFileSuffix = filterInfo.timeFilterMode === "year" 
      ? `Nam${filterInfo.currentYear}`
      : `${filterInfo.timeFilterMode}_${timeLabel.replace(/[\/\s]/g, "")}`;
      
    const empSuffix = selectedEmployeeEmails && selectedEmployeeEmails.length > 0
      ? `_${selectedEmployeeEmails.length}NS`
      : "";
    const deptSuffix = selectedDepartmentCodes && selectedDepartmentCodes.length > 0
      ? `_Phong${selectedDepartmentCodes.join("-")}`
      : "";

    saveAs(blob, `DanhSachDuAn_${timeFileSuffix}${deptSuffix}${empSuffix}_${now.toISOString().slice(0, 10)}.xlsx`);
  }

  // ── 2. Export Project-Effort Matrix (Vertical Merged Layout) ──
  public static async exportProjectEffortMatrix(
    projects: IProject[],
    employees: { email: string; name: string }[],
    filterInfo: {
      timeFilterMode: string;
      currentYear: number;
      currentMonth?: number;
      currentQuarter?: number;
      currentWeek?: number;
      activeFiltersCount: number;
    },
    context: WebPartContext,
    selectedEmployeeEmails?: string[],
    selectedDepartmentCodes?: string[]
  ): Promise<void> {
    const worklogRepo = new WorklogRepository(context);
    
    // Fetch worklogs for the filtered projects in parallel
    const worklogPromises = projects.map(p => worklogRepo.getByProjectId(p.id));
    const worklogsArrays = await Promise.all(worklogPromises);
    let allWorklogs = worklogsArrays.flat();

    // Filter worklogs in-memory by selected period
    allWorklogs = this.filterWorklogsByPeriod(allWorklogs, filterInfo);

    // Filter by role scope permissions
    allWorklogs = await this.filterWorklogsByPermission(allWorklogs, projects, context);

    if (selectedDepartmentCodes && selectedDepartmentCodes.length > 0) {
      const deptRepo = new DepartmentRepository(context);
      const allDeptEmails = new Set<string>();
      for (const code of selectedDepartmentCodes) {
        const emails = await deptRepo.getEmailsByDeptCode(code);
        emails.forEach(e => allDeptEmails.add(e.toLowerCase()));
      }
      allWorklogs = allWorklogs.filter(w => allDeptEmails.has(w.employeeEmail.toLowerCase()));
      
      const activeProjectIds = new Set(allWorklogs.map(w => w.projectId));
      projects = projects.filter(p => activeProjectIds.has(p.id));
    }

    if (selectedEmployeeEmails && selectedEmployeeEmails.length > 0) {
      const emailLowers = new Set(selectedEmployeeEmails.map(e => e.toLowerCase()));
      allWorklogs = allWorklogs.filter(w => emailLowers.has(w.employeeEmail.toLowerCase()));
      
      const activeProjectIds = new Set(allWorklogs.map(w => w.projectId));
      projects = projects.filter(p => activeProjectIds.has(p.id));
    }

    // Determine dynamic columns based on period
    const columnsList = this.getMatrixTimeColumns(filterInfo);

    const wb = new ExcelJS.Workbook();
    wb.creator = "CTIN SRM";
    wb.created = new Date();

    const sheet = wb.addWorksheet("Ma trận nỗ lực");
    sheet.views = [{ showGridLines: true }];

    // Company Header
    sheet.getCell("A1").value = "CÔNG TY CỔ PHẦN VIỄN THÔNG - TIN HỌC BƯU ĐIỆN";
    sheet.getCell("A1").font = { bold: true, size: 9, color: { argb: "FF4B5563" } };
    sheet.getCell("A2").value = "TRUNG TÂM TƯ VẤN GIẢI PHÁP";
    sheet.getCell("A2").font = { bold: true, size: 9, color: { argb: "FF006AAD" } };

    // Title
    sheet.mergeCells("D4:H4");
    const titleCell = sheet.getCell("D4");
    titleCell.value = "MA TRẬN PHÂN BỔ NỖ LỰC DỰ ÁN";
    titleCell.font = { bold: true, size: 16, color: { argb: "FF006AAD" } };
    titleCell.alignment = { horizontal: "center", vertical: "middle" };
    sheet.getRow(4).height = 28;

    // Subtitle
    sheet.mergeCells("D5:H5");
    const subtitleCell = sheet.getCell("D5");
    const timeLabel = this.getTimeLabel(filterInfo);
    const activeFiltersText = filterInfo.activeFiltersCount > 0 ? ` Có áp dụng bộ lọc phụ (${filterInfo.activeFiltersCount})` : "";
    subtitleCell.value = `Kỳ báo cáo: ${timeLabel} | Tổng số dự án: ${projects.length} |${activeFiltersText}`;
    subtitleCell.font = { italic: true, size: 9.5, color: { argb: "FF6B7280" } };
    subtitleCell.alignment = { horizontal: "center", vertical: "middle" };
    sheet.getRow(5).height = 18;

    // Export date
    sheet.mergeCells("D6:H6");
    const dateCell = sheet.getCell("D6");
    const now = new Date();
    const formattedDate = `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    dateCell.value = `Ngày xuất báo cáo: ${formattedDate}`;
    dateCell.font = { italic: true, size: 9, color: { argb: "FF9CA3AF" } };
    dateCell.alignment = { horizontal: "center", vertical: "middle" };
    sheet.getRow(6).height = 16;

    sheet.getRow(7).height = 10;

    // Define base columns width
    const baseCols = [
      { key: "stt", width: 6 },
      { key: "code", width: 18 },
      { key: "title", width: 30 },
      { key: "description", width: 35 },
      { key: "startDate", width: 15 },
      { key: "employee", width: 20 },
      { key: "role", width: 12 },
      { key: "customer", width: 20 },
      { key: "bu", width: 8 },
      { key: "am", width: 20 },
      { key: "technologies", width: 25 },
      { key: "stage", width: 15 },
      { key: "result", width: 15 },
      { key: "currentProgress", width: 20 },
    ];
    
    // Add dynamic columns widths
    const dynamicCols = columnsList.map(c => ({ key: c.key, width: 28 }));
    const endCols = [
      { key: "totalEffort", width: 12 },
      { key: "nextPlan", width: 30 },
      { key: "risk", width: 30 },
      { key: "recommendation", width: 30 },
    ];

    sheet.columns = [...baseCols, ...dynamicCols, ...endCols];

    // Set header labels in row 8
    const headers = [
      "STT", "Mã dự án", "Tên dự án", "Mô tả dự án", "Bắt đầu", "Nhân viên",
      "Vai trò", "Khách hàng", "BU", "AM", "Công nghệ", "Giai đoạn", "Kết quả dự án", "Tiến độ hiện tại",
      ...columnsList.map(c => c.label), "Tổng công",
      "Kế hoạch tiếp theo", "Rủi ro/Khó khăn", "Kiến nghị"
    ];

    const headerRow = sheet.getRow(8);
    headerRow.height = 30;
    headerRow.values = headers;

    // Style headers row
    const totalHeaderCells = headers.length;
    for (let i = 1; i <= totalHeaderCells; i++) {
      const cell = headerRow.getCell(i);
      
      // Paint effort/week columns and Total column with a slightly softer color (green tint or secondary)
      const isWeekCol = i >= 15 && i < 15 + columnsList.length;
      const isTotalCol = i === 15 + columnsList.length;
      const headerColor = (isWeekCol || isTotalCol) ? "FF2E7D32" : "FF006AAD";

      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: headerColor },
      };
      cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10, name: "Segoe UI" };
      cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
      cell.border = {
        top: { style: "thin", color: { argb: "FFD1D5DB" } },
        bottom: { style: "medium", color: { argb: "FF1F2937" } },
        left: { style: "thin", color: { argb: "FFD1D5DB" } },
        right: { style: "thin", color: { argb: "FFD1D5DB" } },
      };
    }

    let cursorIdx = 1;

    // Grouping & rendering rows
    projects.forEach((p, pIdx) => {
      // Find worklogs for this project
      const projWorklogs = allWorklogs.filter(w => w.projectId === p.id);

      // Find employees who contributed to this project
      const employeeMap = new Map<string, { name: string; email: string; logs: IWorklog[] }>();
      projWorklogs.forEach(w => {
        const email = w.employeeEmail.toLowerCase();
        if (!employeeMap.has(email)) {
          employeeMap.set(email, { name: w.employeeName, email, logs: [] });
        }
        employeeMap.get(email)!.logs.push(w);
      });

      const amName = matchEmployeeName(p.am, employees) || formatProjectPerson(p.am) || p.am || "—";
      const leaderName = matchEmployeeName(p.leaderEmail || "", employees) || p.leaderName || "—";
      const technologies = p.technologyTitles?.join(", ") || "—";
      const stage = p.milestoneTitle || "—";
      const result = p.statusTitle || "—";
      const currentProgress = p.currentProgress || "—";
      const startDateStr = p.startDate ? new Date(p.startDate).toLocaleDateString("vi-VN") : "—";
      const projCode = p.projectCode || p.internalCode || "—";
      const projName = p.title || "—";
      const projDesc = p.description || "—";
      const customer = p.customer || "—";
      const bu = p.businessUnitCode || "—";

      let contributors = Array.from(employeeMap.values()).sort((a, b) => a.name.localeCompare(b.name, "vi"));

      if (contributors.length === 0) {
        const mockLog: IWorklog = {
          id: -p.id,
          employeeEmail: p.leaderEmail || "",
          employeeName: p.leaderName || "—",
          week: 0,
          year: filterInfo.currentYear,
          weekLabel: "",
          activityType: "Project",
          projectId: p.id,
          projectTitle: p.title,
          effort: 0,
          scope: "",
          description: "",
          createdAt: new Date().toISOString(),
          modifiedAt: new Date().toISOString()
        };
        contributors.push({ name: "—", email: "", logs: [mockLog] });
      }

      contributors.forEach((contributor) => {
        let role = "Hỗ trợ";
        if (contributor.email && p.leaderEmail?.toLowerCase() === contributor.email.toLowerCase()) {
          role = "Chủ trì";
        }

        let latestLog = contributor.logs[0];
        for (const wl of contributor.logs) {
          const wTime = wl.year * 100 + wl.week;
          const lTime = (latestLog?.year || 0) * 100 + (latestLog?.week || 0);
          if (wTime > lTime) {
            latestLog = wl;
          }
        }

        const scopeData: Record<string, any> = {
          stt: cursorIdx++,
          code: projCode,
          title: projName,
          description: projDesc,
          startDate: startDateStr,
          employee: contributor.name,
          role: role,
          customer: customer,
          bu: bu,
          am: amName,
          technologies: technologies,
          stage: stage,
          result: result,
          currentProgress: currentProgress,
          nextPlan: latestLog?.nextPlan || "—",
          risk: latestLog?.risk || "—",
          recommendation: latestLog?.recommendation || latestLog?.risk || "—",
        };

        const effortData: Record<string, any> = {};
        const descData: Record<string, any> = {};

        let totalEffortVal = 0;
        columnsList.forEach(col => {
          const colLogs = contributor.logs.filter(col.match);
          if (colLogs.length > 0) {
            const scopeText = colLogs.map(l => l.scope || l.description || "").filter(Boolean).join("\n");
            const effortVal = colLogs.reduce((sum, l) => sum + (l.effort || 0), 0);
            const descText = colLogs.map(l => l.description || "").filter(Boolean).join("\n");

            scopeData[col.key] = scopeText || "—";
            effortData[col.key] = effortVal > 0 ? effortVal : "";
            descData[col.key] = descText || "—";
            totalEffortVal += effortVal;
          } else {
            scopeData[col.key] = "—";
            effortData[col.key] = "";
            descData[col.key] = "—";
          }
        });

        effortData.totalEffort = totalEffortVal > 0 ? totalEffortVal : "";

        const rScope = sheet.addRow(scopeData);
        const rEffort = sheet.addRow(effortData);
        const rDesc = sheet.addRow(descData);

        const startRow = rScope.number;
        const endRow = rDesc.number;

        // Merge base columns (columns 1 to 14) vertically
        for (let col = 1; col <= 14; col++) {
          sheet.mergeCells(startRow, col, endRow, col);
          const cell = rScope.getCell(col);
          cell.alignment = {
            vertical: "middle",
            horizontal: [1, 2, 5, 6, 7, 9, 12, 13].includes(col) ? "center" : "left",
            wrapText: true
          };
        }

        // Merge totalEffort column
        const totalColIdx = 14 + columnsList.length + 1;
        sheet.mergeCells(startRow, totalColIdx, endRow, totalColIdx);
        const totalCell = rScope.getCell(totalColIdx);
        totalCell.value = totalEffortVal > 0 ? totalEffortVal : "—";
        totalCell.font = { bold: true, size: 11, color: { argb: "FF375623" } };
        totalCell.alignment = { vertical: "middle", horizontal: "center" };
        totalCell.numFmt = "0.0";

        // Merge notes columns (NextPlan, Risk, Recommendation)
        for (let col = totalColIdx + 1; col <= totalColIdx + 3; col++) {
          sheet.mergeCells(startRow, col, endRow, col);
          const cell = rScope.getCell(col);
          cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
        }

        // Style week cells
        for (let c = 15; c < 15 + columnsList.length; c++) {
          const scopeCell = rScope.getCell(c);
          scopeCell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
          scopeCell.font = { bold: true, size: 10, color: { argb: "FF1F4E79" } };
          scopeCell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFF2F2F2" }
          };

          const effortCell = rEffort.getCell(c);
          effortCell.alignment = { horizontal: "center", vertical: "middle" };
          effortCell.font = { bold: true, size: 11, color: { argb: "FF375623" } };
          if (effortCell.value && effortCell.value !== "") {
            effortCell.numFmt = "0.0";
          } else {
            effortCell.value = "—";
          }

          const descCell = rDesc.getCell(c);
          descCell.alignment = { horizontal: "left", vertical: "middle", wrapText: true };
          descCell.font = { size: 9.5, italic: true };
          if (!descCell.value || descCell.value === "") {
            descCell.value = "—";
            descCell.alignment = { horizontal: "center", vertical: "middle" };
          }
        }

        // Apply borders and alternating background colors based on project block indices
        const isEvenProject = pIdx % 2 === 1;
        const rowBgColor = isEvenProject ? "FFF8FAFC" : "FFFFFFFF";
        const borderStyle: ExcelJS.Border = { style: "thin", color: { argb: "FFD1D5DB" } };

        [rScope, rEffort, rDesc].forEach(row => {
          row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
            if (colNumber <= totalColIdx + 3) {
              cell.border = {
                top: borderStyle,
                bottom: borderStyle,
                left: borderStyle,
                right: borderStyle
              };
              
              // Apply alternating backgrounds to metadata and notes (since they are merged, styling all rows in the block is safest)
              const isMetadataCol = colNumber <= 14;
              const isNotesCol = colNumber > totalColIdx;
              if (isMetadataCol || isNotesCol) {
                cell.fill = {
                  type: "pattern",
                  pattern: "solid",
                  fgColor: { argb: rowBgColor }
                };
              }
            }
          });
        });

        // Set row heights based on contents
        let maxScopeLines = 1;
        let maxDescLines = 1;
        for (let c = 15; c < 15 + columnsList.length; c++) {
          const scopeVal = rScope.getCell(c).value;
          if (typeof scopeVal === "string") {
            maxScopeLines = Math.max(maxScopeLines, scopeVal.split("\n").length);
          }
          const descVal = rDesc.getCell(c).value;
          if (typeof descVal === "string") {
            maxDescLines = Math.max(maxDescLines, descVal.split("\n").length);
          }
        }
        rScope.height = Math.max(24, maxScopeLines * 15 + 8);
        rEffort.height = 20;
        rDesc.height = Math.max(26, maxDescLines * 14 + 8);
      });
    });

    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    const timeFileSuffix = filterInfo.timeFilterMode === "year" 
      ? `MaTran_Nam${filterInfo.currentYear}`
      : `MaTran_${filterInfo.timeFilterMode}_${timeLabel.replace(/[\/\s]/g, "")}`;

    const empSuffix = selectedEmployeeEmails && selectedEmployeeEmails.length > 0
      ? `_${selectedEmployeeEmails.length}NS`
      : "";
    const deptSuffix = selectedDepartmentCodes && selectedDepartmentCodes.length > 0
      ? `_Phong${selectedDepartmentCodes.join("-")}`
      : "";

    saveAs(blob, `BaoCaoMaTranNoLuc_${timeFileSuffix}${deptSuffix}${empSuffix}_${now.toISOString().slice(0, 10)}.xlsx`);
  }


  // ── 3. Export Detailed Worklogs ──
  public static async exportDetailedWorklogs(
    projects: IProject[],
    employees: { email: string; name: string }[],
    filterInfo: {
      timeFilterMode: string;
      currentYear: number;
      currentMonth?: number;
      currentQuarter?: number;
      currentWeek?: number;
      activeFiltersCount: number;
    },
    context: WebPartContext,
    selectedEmployeeEmails?: string[],
    selectedDepartmentCodes?: string[]
  ): Promise<void> {
    const now = new Date();
    const worklogRepo = new WorklogRepository(context);

    // Fetch worklogs in parallel
    const worklogPromises = projects.map(p => worklogRepo.getByProjectId(p.id));
    const worklogsArrays = await Promise.all(worklogPromises);
    let allWorklogs = worklogsArrays.flat();

    // Filter in memory
    allWorklogs = this.filterWorklogsByPeriod(allWorklogs, filterInfo);

    // Filter by role scope permissions
    allWorklogs = await this.filterWorklogsByPermission(allWorklogs, projects, context);

    if (selectedDepartmentCodes && selectedDepartmentCodes.length > 0) {
      const deptRepo = new DepartmentRepository(context);
      const allDeptEmails = new Set<string>();
      for (const code of selectedDepartmentCodes) {
        const emails = await deptRepo.getEmailsByDeptCode(code);
        emails.forEach(e => allDeptEmails.add(e.toLowerCase()));
      }
      allWorklogs = allWorklogs.filter(w => allDeptEmails.has(w.employeeEmail.toLowerCase()));
      
      const activeProjectIds = new Set(allWorklogs.map(w => w.projectId));
      projects = projects.filter(p => activeProjectIds.has(p.id));
    }

    if (selectedEmployeeEmails && selectedEmployeeEmails.length > 0) {
      const emailLowers = new Set(selectedEmployeeEmails.map(e => e.toLowerCase()));
      allWorklogs = allWorklogs.filter(w => emailLowers.has(w.employeeEmail.toLowerCase()));
      
      const activeProjectIds = new Set(allWorklogs.map(w => w.projectId));
      projects = projects.filter(p => activeProjectIds.has(p.id));
    }

    // Sort by Date Modified desc
    allWorklogs = [...allWorklogs].sort((a, b) => {
      const dateA = a.modifiedAt ? new Date(a.modifiedAt).getTime() : 0;
      const dateB = b.modifiedAt ? new Date(b.modifiedAt).getTime() : 0;
      return dateB - dateA;
    });

    const wb = new ExcelJS.Workbook();
    wb.creator = "CTIN SRM";
    wb.created = new Date();

    const sheet = wb.addWorksheet("Nhật ký chi tiết");
    sheet.views = [{ showGridLines: true }];

    // Company Header
    sheet.getCell("A1").value = "CÔNG TY CỔ PHẦN VIỄN THÔNG - TIN HỌC BƯU ĐIỆN";
    sheet.getCell("A1").font = { bold: true, size: 9, color: { argb: "FF4B5563" } };
    sheet.getCell("A2").value = "TRUNG TÂM TƯ VẤN GIẢI PHÁP";
    sheet.getCell("A2").font = { bold: true, size: 9, color: { argb: "FF006AAD" } };

    // Title
    sheet.mergeCells("D4:H4");
    const titleCell = sheet.getCell("D4");
    titleCell.value = "NHẬT KÝ CÔNG VIỆC DỰ ÁN CHI TIẾT";
    titleCell.font = { bold: true, size: 16, color: { argb: "FF006AAD" } };
    titleCell.alignment = { horizontal: "center", vertical: "middle" };
    sheet.getRow(4).height = 28;

    // Subtitle
    sheet.mergeCells("D5:H5");
    const subtitleCell = sheet.getCell("D5");
    const timeLabel = this.getTimeLabel(filterInfo);
    const activeFiltersText = filterInfo.activeFiltersCount > 0 ? ` Có áp dụng bộ lọc phụ (${filterInfo.activeFiltersCount})` : "";
    subtitleCell.value = `Kỳ báo cáo: ${timeLabel} | Tổng số bản ghi nhật ký: ${allWorklogs.length} |${activeFiltersText}`;
    subtitleCell.font = { italic: true, size: 9.5, color: { argb: "FF6B7280" } };
    subtitleCell.alignment = { horizontal: "center", vertical: "middle" };
    sheet.getRow(5).height = 18;

    sheet.getRow(6).height = 10;

    sheet.columns = [
      { key: "stt", width: 6 },
      { key: "code", width: 18 },
      { key: "title", width: 25 },
      { key: "employee", width: 22 },
      { key: "time", width: 14 },
      { key: "activity", width: 18 },
      { key: "phase", width: 18 },
      { key: "progress", width: 18 },
      { key: "status", width: 18 },
      { key: "scope", width: 25 },
      { key: "effort", width: 12 },
      { key: "desc", width: 45 },
      { key: "next", width: 35 },
      { key: "risk", width: 35 },
      { key: "recommendation", width: 35 },
    ];

    const headers = [
      "STT", "Mã dự án", "Tên dự án", "Nhân viên", "Thời gian", 
      "Phân loại", "Giai đoạn", "Tiến độ hiện tại", "Trạng thái",
      "Phạm vi công việc", "Số công (Ngày)", "Nội dung chi tiết", "Kế hoạch tiếp theo",
      "Rủi ro / Khó khăn", "Kiến nghị"
    ];

    const headerRow = sheet.getRow(7);
    headerRow.height = 30;
    headerRow.values = headers;

    const totalHeaders = headers.length;
    for (let i = 1; i <= totalHeaders; i++) {
      const cell = headerRow.getCell(i);
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF006AAD" },
      };
      cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10, name: "Segoe UI" };
      cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
      cell.border = {
        top: { style: "thin", color: { argb: "FFD1D5DB" } },
        bottom: { style: "medium", color: { argb: "FF1F2937" } },
        left: { style: "thin", color: { argb: "FFD1D5DB" } },
        right: { style: "thin", color: { argb: "FFD1D5DB" } },
      };
    }

    allWorklogs.forEach((wl, idx) => {
      const project = projects.find(p => p.id === wl.projectId);
      const projectCode = project ? (project.projectCode || project.internalCode) : "—";
      const projectTitle = project ? project.title : (wl.projectTitle || "—");

      let activityLabel = "Dự án";
      if (wl.activityType === "Learning") activityLabel = "Học tập";
      else if (wl.activityType === "Seminar") activityLabel = "Hội thảo";
      else if (wl.activityType === "Other") activityLabel = "Khác";

      const row = sheet.addRow({
        stt: idx + 1,
        code: projectCode,
        title: projectTitle,
        employee: wl.employeeName || wl.employeeEmail,
        time: `Tuần ${wl.week}/${wl.year}`,
        activity: activityLabel,
        phase: wl.phaseTitle || "—",
        progress: wl.currentProgress || "—",
        status: wl.statusTitle || "—",
        scope: wl.scope || (wl.scopeTitles && wl.scopeTitles.length > 0 ? wl.scopeTitles.join(", ") : "—"),
        effort: wl.effort ?? 0,
        desc: wl.description || "—",
        next: wl.nextPlan || "—",
        risk: wl.risk || "—",
        recommendation: wl.recommendation || "—",
      });

      row.height = 24;

      const isEvenRow = idx % 2 === 1;
      const rowBgColor = isEvenRow ? "FFF8FAFC" : "FFFFFFFF";

      row.eachCell((cell, colNumber) => {
        cell.font = { size: 9.5, name: "Segoe UI" };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: rowBgColor },
        };
        cell.border = thinBorder;

        const centerCols = [1, 2, 5, 6, 7, 8, 9, 11];
        if (centerCols.includes(colNumber)) {
          cell.alignment = { horizontal: "center", vertical: "middle" };
          if (colNumber === 11) cell.numFmt = "0.0";
        } else {
          cell.alignment = { horizontal: "left", vertical: "middle", wrapText: true };
        }
      });
    });

    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    const empSuffix = selectedEmployeeEmails && selectedEmployeeEmails.length > 0
      ? `_${selectedEmployeeEmails.length}NS`
      : "";
    const deptSuffix = selectedDepartmentCodes && selectedDepartmentCodes.length > 0
      ? `_Phong${selectedDepartmentCodes.join("-")}`
      : "";
    const filename = `NhatKyChiTiet_${timeLabel.replace(/[\/\s]/g, "")}${deptSuffix}${empSuffix}_${now.toISOString().slice(0, 10)}.xlsx`;
    saveAs(blob, filename);
  }

  // ── Helper functions ──
  
  private static getTimeLabel(filterInfo: {
    timeFilterMode: string;
    currentYear: number;
    currentMonth?: number;
    currentQuarter?: number;
    currentWeek?: number;
  }): string {
    if (filterInfo.timeFilterMode === "year") {
      return `Năm ${filterInfo.currentYear}`;
    } else if (filterInfo.timeFilterMode === "quarter" && filterInfo.currentQuarter) {
      return `Quý ${filterInfo.currentQuarter}/${filterInfo.currentYear}`;
    } else if (filterInfo.timeFilterMode === "month" && filterInfo.currentMonth) {
      return `Tháng ${filterInfo.currentMonth}/${filterInfo.currentYear}`;
    } else if (filterInfo.timeFilterMode === "week" && filterInfo.currentWeek) {
      return `Tuần ${filterInfo.currentWeek}/${filterInfo.currentYear}`;
    }
    return "";
  }

  private static filterWorklogsByPeriod(
    worklogs: IWorklog[],
    filterInfo: {
      timeFilterMode: string;
      currentYear: number;
      currentMonth?: number;
      currentQuarter?: number;
      currentWeek?: number;
    }
  ): IWorklog[] {
    const { timeFilterMode, currentYear, currentMonth, currentQuarter, currentWeek } = filterInfo;

    if (timeFilterMode === "week" && currentWeek) {
      return worklogs.filter(w => w.week === currentWeek && w.year === currentYear);
    }

    if (timeFilterMode === "month" && currentMonth) {
      const startD = new Date(currentYear, currentMonth - 1, 1, 0, 0, 0, 0);
      const endD = new Date(currentYear, currentMonth, 0, 23, 59, 59, 999);
      return worklogs.filter(w => {
        if (w.year !== currentYear) return false;
        const wr = getWeekRange(w.week, w.year);
        const wStart = new Date(wr.start); wStart.setHours(0, 0, 0, 0);
        const wEnd = new Date(wr.end); wEnd.setDate(wEnd.getDate() + 2); wEnd.setHours(23, 59, 59, 999);
        return wStart <= endD && wEnd >= startD;
      });
    }

    if (timeFilterMode === "quarter" && currentQuarter) {
      const startMonth = (currentQuarter - 1) * 3;
      const startD = new Date(currentYear, startMonth, 1, 0, 0, 0, 0);
      const endD = new Date(currentYear, startMonth + 3, 0, 23, 59, 59, 999);
      return worklogs.filter(w => {
        if (w.year !== currentYear) return false;
        const wr = getWeekRange(w.week, w.year);
        const wStart = new Date(wr.start); wStart.setHours(0, 0, 0, 0);
        const wEnd = new Date(wr.end); wEnd.setDate(wEnd.getDate() + 2); wEnd.setHours(23, 59, 59, 999);
        return wStart <= endD && wEnd >= startD;
      });
    }

    if (timeFilterMode === "year") {
      return worklogs.filter(w => w.year === currentYear);
    }

    return worklogs;
  }

  private static async filterWorklogsByPermission(
    allWorklogs: IWorklog[],
    projects: IProject[],
    context: WebPartContext
  ): Promise<IWorklog[]> {
    const currentUserEmail = context.pageContext.user.email;
    if (!currentUserEmail) return allWorklogs;

    const deptRepo = new DepartmentRepository(context);
    const projRepo = new ProjectRepository(context);
    const projService = new ProjectService(projRepo, deptRepo);

    const scopeInfo = await projService.getScopeInfo(currentUserEmail);
    const isManager = scopeInfo.role === SRMRole.Manager;
    const isUnitManager = scopeInfo.role === SRMRole.UnitManager;

    if (isManager) {
      return allWorklogs;
    }

    const lowerCurrentUserEmail = currentUserEmail.toLowerCase();

    if (isUnitManager) {
      let deptEmails: string[] = [];
      if (scopeInfo.departmentCode) {
        deptEmails = await deptRepo.getEmailsByDeptCode(scopeInfo.departmentCode);
      }
      const lowerDeptEmails = deptEmails.map(e => e.toLowerCase());

      return allWorklogs.filter(wl => {
        const project = projects.find(p => p.id === wl.projectId);
        const isLeaderOfProject = project?.leaderEmail?.toLowerCase() === lowerCurrentUserEmail;
        return isLeaderOfProject || lowerDeptEmails.includes(wl.employeeEmail.toLowerCase());
      });
    }

    // Default for Employee / Support role
    return allWorklogs.filter(wl => {
      const project = projects.find(p => p.id === wl.projectId);
      const isLeaderOfProject = project?.leaderEmail?.toLowerCase() === lowerCurrentUserEmail;
      return isLeaderOfProject || wl.employeeEmail.toLowerCase() === lowerCurrentUserEmail;
    });
  }

  private static getMatrixTimeColumns(filterInfo: {
    timeFilterMode: string;
    currentYear: number;
    currentMonth?: number;
    currentQuarter?: number;
    currentWeek?: number;
  }): ITimeColumn[] {
    const { timeFilterMode, currentYear, currentMonth, currentQuarter, currentWeek } = filterInfo;
    const columns: ITimeColumn[] = [];

    if (timeFilterMode === "week" && currentWeek) {
      columns.push({
        key: `W${currentWeek}`,
        label: `Tuần ${currentWeek}`,
        match: (wl) => wl.week === currentWeek && wl.year === currentYear
      });
    } else if (timeFilterMode === "month" && currentMonth) {
      const startD = new Date(currentYear, currentMonth - 1, 1);
      const endD = new Date(currentYear, currentMonth, 0);
      const startWeek = getISOWeekNumber(startD);
      let endWeek = getISOWeekNumber(endD);
      if (endWeek < startWeek) endWeek = 53;
      
      for (let w = startWeek; w <= endWeek; w++) {
        columns.push({
          key: `W${w}`,
          label: `Tuần ${w}`,
          match: (wl) => wl.week === w && wl.year === currentYear
        });
      }
    } else if (timeFilterMode === "quarter" && currentQuarter) {
      const startMonth = (currentQuarter - 1) * 3;
      const startD = new Date(currentYear, startMonth, 1);
      const endD = new Date(currentYear, startMonth + 3, 0);
      const startWeek = getISOWeekNumber(startD);
      let endWeek = getISOWeekNumber(endD);
      if (endWeek < startWeek) endWeek = 53;

      for (let w = startWeek; w <= endWeek; w++) {
        columns.push({
          key: `W${w}`,
          label: `Tuần ${w}`,
          match: (wl) => wl.week === w && wl.year === currentYear
        });
      }
    } else if (timeFilterMode === "year") {
      // ISO 8601: Dec 28 is always in the last ISO week of the year,
      // so this correctly handles years with 53 weeks (e.g. 2026).
      const lastISOWeek = getISOWeekNumber(new Date(currentYear, 11, 28));
      for (let w = 1; w <= lastISOWeek; w++) {
        columns.push({
          key: `W${w}`,
          label: `Tuần ${w}`,
          match: (wl) => wl.week === w && wl.year === currentYear
        });
      }
    }

    return columns;
  }
}
