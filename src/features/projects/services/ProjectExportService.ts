import * as ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import { IProject } from "../models/IProject";
import { formatProjectPerson } from "../utils/projectPeople";
import { removeVietnameseTones } from "@core/helper";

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

export default class ProjectExportService {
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
    }
  ): Promise<void> {
    const wb = new ExcelJS.Workbook();
    wb.creator = "CTIN SRM";
    wb.created = new Date();

    const sheet = wb.addWorksheet("Danh sách dự án");

    // Enable gridlines
    sheet.views = [{ showGridLines: true }];

    // ── Row 1-2: Company header ──
    sheet.getCell("A1").value = "CÔNG TY CỔ PHẦN VIỄN THÔNG - TIN HỌC BƯU ĐIỆN";
    sheet.getCell("A1").font = { bold: true, size: 9, color: { argb: "FF4B5563" } };
    sheet.getCell("A2").value = "TRUNG TÂM TƯ VẤN GIẢI PHÁP";
    sheet.getCell("A2").font = { bold: true, size: 9, color: { argb: "FF006AAD" } };

    // ── Title ──
    sheet.mergeCells("D4:H4");
    const titleCell = sheet.getCell("D4");
    titleCell.value = "DANH SÁCH TỔNG HỢP DỰ ÁN";
    titleCell.font = { bold: true, size: 16, color: { argb: "FF006AAD" } };
    titleCell.alignment = { horizontal: "center", vertical: "middle" };
    sheet.getRow(4).height = 28;

    // ── Subtitle (Filters and metadata) ──
    sheet.mergeCells("D5:H5");
    const subtitleCell = sheet.getCell("D5");
    
    let timeLabel = "";
    if (filterInfo.timeFilterMode === "year") {
      timeLabel = `Năm ${filterInfo.currentYear}`;
    } else if (filterInfo.timeFilterMode === "quarter" && filterInfo.currentQuarter) {
      timeLabel = `Quý ${filterInfo.currentQuarter}/${filterInfo.currentYear}`;
    } else if (filterInfo.timeFilterMode === "month" && filterInfo.currentMonth) {
      timeLabel = `Tháng ${filterInfo.currentMonth}/${filterInfo.currentYear}`;
    } else if (filterInfo.timeFilterMode === "week" && filterInfo.currentWeek) {
      timeLabel = `Tuần ${filterInfo.currentWeek}/${filterInfo.currentYear}`;
    }

    const activeFiltersText = filterInfo.activeFiltersCount > 0 ? ` Có áp dụng bộ lọc phụ (${filterInfo.activeFiltersCount})` : "";
    subtitleCell.value = `Bộ lọc thời gian: ${timeLabel} | Tổng số dự án: ${projects.length} |${activeFiltersText}`;
    subtitleCell.font = { italic: true, size: 9.5, color: { argb: "FF6B7280" } };
    subtitleCell.alignment = { horizontal: "center", vertical: "middle" };
    sheet.getRow(5).height = 18;

    // ── Export date ──
    sheet.mergeCells("D6:H6");
    const dateCell = sheet.getCell("D6");
    const now = new Date();
    const formattedDate = `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    dateCell.value = `Ngày xuất báo cáo: ${formattedDate}`;
    dateCell.font = { italic: true, size: 9, color: { argb: "FF9CA3AF" } };
    dateCell.alignment = { horizontal: "center", vertical: "middle" };
    sheet.getRow(6).height = 16;

    sheet.getRow(7).height = 10; // spacing row

    // ── Table Column Definition ──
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

    // ── Style Table Headers ──
    const headerRow = sheet.getRow(8);
    headerRow.height = 30;
    headerRow.values = [
      "STT",
      "Mã dự án",
      "Tên dự án",
      "Mô tả dự án",
      "Bắt đầu",
      "Giai đoạn",
      "Kết quả dự án",
      "Ngân sách",
      "Khách hàng",
      "BU",
      "AM",
      "Phụ trách",
      "Thành viên",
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

    const thinBorder: Partial<ExcelJS.Borders> = {
      top: { style: "thin", color: { argb: "FFE5E7EB" } },
      bottom: { style: "thin", color: { argb: "FFE5E7EB" } },
      left: { style: "thin", color: { argb: "FFE5E7EB" } },
      right: { style: "thin", color: { argb: "FFE5E7EB" } },
    };

    // ── Populate Table Data ──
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

        // Custom cell alignments & formats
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

    // ── Generate & Save File ──
    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    
    const timeFileSuffix = filterInfo.timeFilterMode === "year" 
      ? `Nam${filterInfo.currentYear}`
      : `${filterInfo.timeFilterMode}_${timeLabel.replace(/[\/\s]/g, "")}`;
      
    saveAs(blob, `DanhSachDuAn_${timeFileSuffix}_${now.toISOString().slice(0, 10)}.xlsx`);
  }
}
