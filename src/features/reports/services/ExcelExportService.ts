import type { WebPartContext } from "@microsoft/sp-webpart-base";
import * as ExcelJS from "exceljs";
import { saveAs } from "file-saver";

import { ProjectRepository, type IProject } from "@features/projects";
import { WorklogRepository } from "@features/reports";
import DepartmentRepository from "@core/repositories/DepartmentRepository";
import { hoursToDays } from "@core/helper";
import {
  renderBarChart,
  renderPieChart,
  renderGroupedBarChart,
} from "../utils/ChartRenderer";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface IExportInput {
  week: number;
  year: number;
  /** Tháng 1 để so sánh nhân sự (1-12) */
  month1: number;
  year1: number;
  /** Tháng 2 để so sánh nhân sự (1-12) */
  month2: number;
  year2: number;
  /** Mục 1.2: Công tác nghiên cứu giải pháp */
  researchNote: string;
  /** Mục 2: Kế hoạch tiếp theo */
  nextPlan: string;
  /** Mục 3: Kiến nghị lãnh đạo */
  feedback: string;
  /** Role của user hiện tại */
  role: "Manager" | "UnitManager";
  /** Mã phòng ban (chỉ dùng khi role = UnitManager) */
  departmentCode?: string;
}

interface IProjectRow {
  label: string;
  inProgress: number;
  completed: number;
  paused: number;
  cancelled: number;
  total: number;
}

interface IBURow {
  bu: string;
  count: number;
}

interface IPersonnelRow {
  name: string;
  target: number;
  actual: number;
}

// ── Colors ───────────────────────────────────────────────────────────────────

const COLORS = {
  headerDark: "1F5C2E",
  headerMid: "2D7A3A",
  headerLight: "E8F5E9",
  totalBg: "C8E6C9",
  white: "FFFFFF",
  textDark: "111827",
  textGray: "6B7280",
  borderGray: "E5E7EB",
};

const CHART_COLORS = {
  inProgress: "#3b82f6",
  completed: "#10b981",
  paused: "#f59e0b",
  cancelled: "#ef4444",
  buPalette: [
    "#3b82f6", "#10b981", "#f59e0b", "#8b5cf6",
    "#ef4444", "#14b8a6", "#f97316", "#6366f1",
  ],
  target: "#94a3b8",
  actual: "#1d4ed8",
};

// ── Helpers ────────────────────────────────────────────────────────────────────

function getWorkingDays(year: number, month: number): number {
  let count = 0;
  const daysInMonth = new Date(year, month, 0).getDate();
  for (let d = 1; d <= daysInMonth; d++) {
    const dow = new Date(year, month - 1, d).getDay();
    if (dow !== 0 && dow !== 6) count++;
  }
  return count;
}

function getWeekBounds(week: number, year: number): { start: Date; end: Date } {
  const jan4 = new Date(year, 0, 4);
  const jan4Day = jan4.getDay() || 7;
  const monday = new Date(jan4);
  monday.setDate(jan4.getDate() - jan4Day + 1 + (week - 1) * 7);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return { start: monday, end: sunday };
}

function normalizeStatus(
  title?: string,
): "inProgress" | "completed" | "paused" | "cancelled" | null {
  if (!title) return null;
  const t = title.toLowerCase();
  if (t.includes("đang") || t.includes("thực hiện")) return "inProgress";
  if (t.includes("hoàn thành")) return "completed";
  if (t.includes("tạm") || t.includes("hoãn") || t.includes("dừng")) return "paused";
  if (t.includes("hủy") || t.includes("cancel")) return "cancelled";
  return "inProgress";
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const data = base64.replace(/^data:image\/png;base64,/, "");
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

// ── Style helpers ──────────────────────────────────────────────────────────────

function applyHeaderStyle(cell: ExcelJS.Cell, dark = true): void {
  cell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: `FF${dark ? COLORS.headerDark : COLORS.headerMid}` },
  };
  cell.font = { bold: true, color: { argb: `FF${COLORS.white}` }, size: 11 };
  cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  cell.border = {
    top: { style: "thin", color: { argb: "FFD1D5DB" } },
    bottom: { style: "thin", color: { argb: "FFD1D5DB" } },
    left: { style: "thin", color: { argb: "FFD1D5DB" } },
    right: { style: "thin", color: { argb: "FFD1D5DB" } },
  };
}

function applyDataStyle(cell: ExcelJS.Cell, altRow = false): void {
  cell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: altRow ? `FF${COLORS.headerLight}` : `FF${COLORS.white}` },
  };
  cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  cell.border = {
    top: { style: "thin", color: { argb: "FFE5E7EB" } },
    bottom: { style: "thin", color: { argb: "FFE5E7EB" } },
    left: { style: "thin", color: { argb: "FFE5E7EB" } },
    right: { style: "thin", color: { argb: "FFE5E7EB" } },
  };
  cell.font = { size: 11 };
}

function applyTotalStyle(cell: ExcelJS.Cell): void {
  cell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: `FF${COLORS.totalBg}` },
  };
  cell.font = { bold: true, size: 11 };
  cell.alignment = { vertical: "middle", horizontal: "center" };
}

// ── Data aggregation ─────────────────────────────────────────────────────────

async function aggregateProjectData(
  projectRepo: ProjectRepository,
  filterEmails?: string[],
): Promise<{ rows: IProjectRow[]; buRows: IBURow[]; totalProjects: number }> {
  let active: IProject[];
  if (filterEmails && filterEmails.length > 0) {
    active = await projectRepo.getProjectsByScope("department", filterEmails[0], filterEmails);
  } else {
    active = (await projectRepo.getAll()).filter((p) => !p.isDeleted);
  }

  const milestoneMap = new Map<string, IProjectRow>();
  const buMap = new Map<string, number>();

  for (const p of active) {
    const milestone = p.milestoneTitle || "Khác";
    const status = normalizeStatus(p.statusTitle);

    if (!milestoneMap.has(milestone)) {
      milestoneMap.set(milestone, {
        label: milestone,
        inProgress: 0, completed: 0, paused: 0, cancelled: 0, total: 0,
      });
    }
    const row = milestoneMap.get(milestone)!;
    if (status === "inProgress") row.inProgress++;
    else if (status === "completed") row.completed++;
    else if (status === "paused") row.paused++;
    else if (status === "cancelled") row.cancelled++;
    row.total++;

    const bu = p.businessUnitCode || "Khác";
    buMap.set(bu, (buMap.get(bu) || 0) + 1);
  }

  const rows = Array.from(milestoneMap.values());
  const buRows = Array.from(buMap.entries()).map(([bu, count]) => ({ bu, count }));
  return { rows, buRows, totalProjects: active.length };
}

async function aggregatePersonnel(
  worklogRepo: WorklogRepository,
  year: number,
  month: number,
  filterEmails?: string[],
): Promise<IPersonnelRow[]> {
  const target = getWorkingDays(year, month);
  const allWorklogs: any[] = [];
  try {
    const allYearWorklogs =
      filterEmails && filterEmails.length > 0
        ? await worklogRepo.getByYearForEmails(year, filterEmails)
        : await worklogRepo.getByYear(year);
    for (const wl of allYearWorklogs) {
      if (wl.year !== year) continue;
      const { start } = getWeekBounds(wl.week, wl.year);
      if (start.getFullYear() === year && start.getMonth() + 1 === month) {
        allWorklogs.push(wl);
      }
    }
  } catch (err) {
    console.error("Failed to fetch worklogs for personnel aggregation", err);
    throw new Error("Không thể tải dữ liệu worklog để thống kê nhân sự. Vui lòng thử lại sau.");
  }

  const empMap = new Map<string, { name: string; effort: number }>();
  for (const wl of allWorklogs) {
    const email = wl.employeeEmail.toLowerCase();
    if (filterEmails && !filterEmails.includes(email)) continue;
    if (!empMap.has(email)) empMap.set(email, { name: wl.employeeName || email, effort: 0 });
    empMap.get(email)!.effort += wl.effort || 0;
  }

  return Array.from(empMap.values()).map(({ name, effort }) => ({
    name,
    target,
    actual: Math.round(hoursToDays(effort) * 10) / 10,
  }));
}

// ── Excel Builder ─────────────────────────────────────────────────────────────

async function buildExcel(
  input: IExportInput,
  projectRows: IProjectRow[],
  buRows: IBURow[],
  totalProjects: number,
  personnel1: IPersonnelRow[],
  personnel2: IPersonnelRow[],
): Promise<Blob> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "CTIN SRM";
  wb.created = new Date();

  // ── Generate charts ─────────────────────────────────────────────────────────
  const statusRows = projectRows.length > 0 ? projectRows : [
    { label: "Hỗ trợ triển khai", inProgress: 0, completed: 0, paused: 0, cancelled: 0, total: 0 },
    { label: "Triển khai", inProgress: 0, completed: 0, paused: 0, cancelled: 0, total: 0 },
    { label: "Tư vấn", inProgress: 0, completed: 0, paused: 0, cancelled: 0, total: 0 },
    { label: "Làm thêm", inProgress: 0, completed: 0, paused: 0, cancelled: 0, total: 0 },
  ];

  const reportMonth = Math.ceil((input.week * 7) / (new Date(input.year, 1, 28).getDate() + 3));
  const monthLabel = `Tháng ${reportMonth}/${input.year}`;

  // Bar chart: project status
  const barChartPng = renderBarChart({
    categories: statusRows.map((r) => r.label),
    datasets: [
      { label: "Đang thực hiện", values: statusRows.map((r) => r.inProgress), color: CHART_COLORS.inProgress },
      { label: "Hoàn thành", values: statusRows.map((r) => r.completed), color: CHART_COLORS.completed },
      { label: "Tạm hoãn/Hủy", values: statusRows.map((r) => r.paused + r.cancelled), color: CHART_COLORS.paused },
    ],
    title: "Trạng thái dự án",
    width: 700,
    height: 320,
  });

  // Pie chart: BU breakdown
  const displayBuRows = buRows.length > 0 ? buRows : [{ bu: "(Chưa có dữ liệu)", count: 1 }];
  const piePng = renderPieChart({
    slices: displayBuRows.map((r, i) => ({
      label: r.bu,
      value: r.count,
      color: CHART_COLORS.buPalette[i % CHART_COLORS.buPalette.length],
    })),
    title: "Thống kê phân bổ nguồn lực cho các BU",
    width: 500,
    height: 300,
  });

  // Grouped bar: personnel T1
  const displayP1 = personnel1.length > 0 ? personnel1 : [{ name: "(Chưa có dữ liệu)", target: 0, actual: 0 }];
  const bar1Png = renderGroupedBarChart({
    categories: displayP1.map((r) => r.name),
    series: [
      { label: "Chỉ tiêu (ngày)", values: displayP1.map((r) => r.target), color: CHART_COLORS.target },
      { label: "Thực tế (ngày)", values: displayP1.map((r) => r.actual), color: CHART_COLORS.actual },
    ],
    title: `Thống kê phân bổ nhân sự T${input.month1}/${input.year1}`,
    width: 700,
    height: 300,
  });

  // Grouped bar: personnel T2
  const displayP2 = personnel2.length > 0 ? personnel2 : [{ name: "(Chưa có dữ liệu)", target: 0, actual: 0 }];
  const bar2Png = renderGroupedBarChart({
    categories: displayP2.map((r) => r.name),
    series: [
      { label: "Chỉ tiêu (ngày)", values: displayP2.map((r) => r.target), color: CHART_COLORS.target },
      { label: "Thực tế (ngày)", values: displayP2.map((r) => r.actual), color: CHART_COLORS.actual },
    ],
    title: `Thống kê phân bổ nhân sự T${input.month2}/${input.year2}`,
    width: 700,
    height: 300,
  });

  // Add chart images to workbook
  const imgBarId = wb.addImage({ buffer: base64ToArrayBuffer(barChartPng), extension: "png" });
  const imgPieId = wb.addImage({ buffer: base64ToArrayBuffer(piePng), extension: "png" });
  const imgBar1Id = wb.addImage({ buffer: base64ToArrayBuffer(bar1Png), extension: "png" });
  const imgBar2Id = wb.addImage({ buffer: base64ToArrayBuffer(bar2Png), extension: "png" });

  // ── Sheet: BÁO CÁO ─────────────────────────────────────────────────────────
  const sheet = wb.addWorksheet("BÁO CÁO");

  // Column widths
  sheet.getColumn(1).width = 32;
  sheet.getColumn(2).width = 18;
  sheet.getColumn(3).width = 18;
  sheet.getColumn(4).width = 18;
  sheet.getColumn(5).width = 18;
  sheet.getColumn(6).width = 14;

  // ── Row 1-2: Company header ─────────────────────────────────────────────────
  sheet.mergeCells("A1:C1");
  const r1a = sheet.getCell("A1");
  r1a.value = "CÔNG TY CỔ PHẦN VIỄN THÔNG - TIN HỌC BƯU ĐIỆN";
  r1a.font = { bold: true, size: 11 };
  r1a.alignment = { horizontal: "center" };

  sheet.mergeCells("A2:C2");
  const r2a = sheet.getCell("A2");
  r2a.value = "TRUNG TÂM TỬ VẤN GIẢI PHÁP";
  r2a.font = { bold: true, size: 11 };
  r2a.alignment = { horizontal: "center" };

  sheet.mergeCells("A3:C3");
  sheet.getCell("A3").value = `Số.......BC/TT TVGP`;
  sheet.getCell("A3").alignment = { horizontal: "center" };

  sheet.mergeCells("D1:F1");
  const r1d = sheet.getCell("D1");
  r1d.value = "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM";
  r1d.font = { bold: true, size: 11 };
  r1d.alignment = { horizontal: "center" };

  sheet.mergeCells("D2:F2");
  const r2d = sheet.getCell("D2");
  r2d.value = "Độc lập - Tự do - Hạnh phúc";
  r2d.font = { italic: true, size: 11 };
  r2d.alignment = { horizontal: "center" };

  sheet.mergeCells("D3:F3");
  sheet.getCell("D3").value = `Hà Nội, ngày ... tháng ... năm ${input.year}`;
  sheet.getCell("D3").alignment = { horizontal: "center" };
  sheet.getCell("D3").font = { italic: true };

  // ── Row 5-6: Report title ───────────────────────────────────────────────────
  sheet.getRow(4).height = 10;

  sheet.mergeCells("A5:F5");
  const titleCell = sheet.getCell("A5");
  titleCell.value = "BÁO CÁO";
  titleCell.font = { bold: true, size: 14, underline: true };
  titleCell.alignment = { horizontal: "center" };
  sheet.getRow(5).height = 22;

  sheet.mergeCells("A6:F6");
  const subtitleCell = sheet.getCell("A6");
  subtitleCell.value = `V/v: công nghệ, kỹ thuật, tình hình thực hiện từ và các dự án (${monthLabel})`;
  subtitleCell.font = { italic: true, size: 11 };
  subtitleCell.alignment = { horizontal: "center" };
  sheet.getRow(6).height = 18;

  // ── Row 8: Section 1 ───────────────────────────────────────────────────────
  sheet.getRow(7).height = 8;
  sheet.mergeCells("A8:F8");
  const sec1Cell = sheet.getCell("A8");
  sec1Cell.value = "1. Những công việc đơn vị đã làm – Tư vấn, hỗ trợ và lưu thực hiện các dự án";
  sec1Cell.font = { bold: true, size: 11 };
  sheet.getRow(8).height = 18;

  sheet.mergeCells("A9:F9");
  const sumCell = sheet.getCell("A9");
  sumCell.value = `Trong ${monthLabel}, Trung tâm TVGP đã thực hiện tổng cộng:`;
  sumCell.font = { size: 11 };
  // Total count in same row
  sheet.getCell("F9").value = `${totalProjects} dự án.`;
  sheet.getCell("F9").font = { bold: true, size: 11 };

  // ── Table header row 10 ────────────────────────────────────────────────────
  const tHeaders = ["Trạng thái dự án", "Đang thực hiện", "Hoàn thành", "Tạm hoãn", "Đã dừng/Hủy", "Tổng"];
  ["A", "B", "C", "D", "E", "F"].forEach((col, i) => {
    const cell = sheet.getCell(`${col}10`);
    cell.value = tHeaders[i];
    applyHeaderStyle(cell);
  });
  sheet.getRow(10).height = 30;

  // Data rows starting at 11
  let cursor = 11;
  statusRows.forEach((row, i) => {
    const alt = i % 2 === 1;
    const cells = [
      [row.label, "left"],
      [row.inProgress, "center"],
      [row.completed, "center"],
      [row.paused, "center"],
      [row.cancelled, "center"],
      [row.total, "center"],
    ] as [string | number, string][];
    ["A", "B", "C", "D", "E", "F"].forEach((col, ci) => {
      const cell = sheet.getCell(`${col}${cursor}`);
      cell.value = cells[ci][0];
      applyDataStyle(cell, alt);
      if (ci === 0) cell.alignment = { horizontal: "left", wrapText: true, vertical: "middle" };
    });
    sheet.getRow(cursor).height = 20;
    cursor++;
  });

  // Total row
  const sumIP = statusRows.reduce((s, r) => s + r.inProgress, 0);
  const sumCo = statusRows.reduce((s, r) => s + r.completed, 0);
  const sumPa = statusRows.reduce((s, r) => s + r.paused, 0);
  const sumCa = statusRows.reduce((s, r) => s + r.cancelled, 0);
  const sumTot = statusRows.reduce((s, r) => s + r.total, 0);
  const totalRowData = ["TỔNG", sumIP, sumCo, sumPa, sumCa, sumTot];
  ["A", "B", "C", "D", "E", "F"].forEach((col, ci) => {
    const cell = sheet.getCell(`${col}${cursor}`);
    cell.value = totalRowData[ci];
    applyHeaderStyle(cell, false);
  });
  sheet.getRow(cursor).height = 22;
  cursor++;

  // ── Bar chart: project status ───────────────────────────────────────────────
  cursor++; // blank row
  const barChartStartRow = cursor;
  const barChartRows = 18; // ~300px height
  sheet.addImage(imgBarId, {
    tl: { col: 0, row: cursor - 1, nativeCol: 0, nativeColOff: 0, nativeRow: 0, nativeRowOff: 0 } as any,
    ext: { width: 700, height: 300 },
    editAs: "oneCell",
  } as any);
  cursor += barChartRows + 1;

  // ── BU table ────────────────────────────────────────────────────────────────
  void barChartStartRow; // suppress unused warning
  sheet.mergeCells(`A${cursor}:F${cursor}`);
  sheet.getCell(`A${cursor}`).value = "Tình trạng phân bổ nguồn lực cho các đơn vị:";
  sheet.getCell(`A${cursor}`).font = { bold: true, size: 11 };
  cursor++;

  // BU table header
  const buHeaders = ["Đơn vị", "Hỗ trợ triển khai", "Triển khai", "Tư vấn", "Làm thêm", "Tổng"];
  ["A", "B", "C", "D", "E", "F"].forEach((col, i) => {
    const cell = sheet.getCell(`${col}${cursor}`);
    cell.value = buHeaders[i];
    applyHeaderStyle(cell);
  });
  sheet.getRow(cursor).height = 28;
  cursor++;

  // BU data rows
  displayBuRows.forEach((row, i) => {
    const alt = i % 2 === 1;
    ["A", "B", "C", "D", "E", "F"].forEach((col, ci) => {
      const cell = sheet.getCell(`${col}${cursor}`);
      cell.value = ci === 0 ? row.bu : ci === 5 ? row.count : "";
      applyDataStyle(cell, alt);
      if (ci === 0) cell.alignment = { horizontal: "left", vertical: "middle" };
    });
    sheet.getRow(cursor).height = 20;
    cursor++;
  });

  // ── Pie chart: BU distribution ─────────────────────────────────────────────
  cursor++;
  const pieChartRows = 17;
  sheet.addImage(imgPieId, {
    tl: { col: 0, row: cursor - 1, nativeCol: 0, nativeColOff: 0, nativeRow: 0, nativeRowOff: 0 } as any,
    ext: { width: 700, height: 280 },
    editAs: "oneCell",
  } as any);
  cursor += pieChartRows + 1;

  // ── Grouped bar T1 ─────────────────────────────────────────────────────────
  const bar1Rows = 17;
  sheet.addImage(imgBar1Id, {
    tl: { col: 0, row: cursor - 1, nativeCol: 0, nativeColOff: 0, nativeRow: 0, nativeRowOff: 0 } as any,
    ext: { width: 700, height: 280 },
    editAs: "oneCell",
  } as any);
  cursor += bar1Rows + 1;

  // ── Grouped bar T2 ─────────────────────────────────────────────────────────
  const bar2Rows = 17;
  sheet.addImage(imgBar2Id, {
    tl: { col: 0, row: cursor - 1, nativeCol: 0, nativeColOff: 0, nativeRow: 0, nativeRowOff: 0 } as any,
    ext: { width: 700, height: 280 },
    editAs: "oneCell",
  } as any);
  cursor += bar2Rows + 1;

  // ── Section 1.2 ────────────────────────────────────────────────────────────
  sheet.mergeCells(`A${cursor}:F${cursor}`);
  sheet.getCell(`A${cursor}`).value = "1.2. Công tác nghiên cứu giải pháp Do-net";
  sheet.getCell(`A${cursor}`).font = { bold: true, size: 11 };
  cursor++;

  sheet.mergeCells(`A${cursor}:F${cursor + 3}`);
  const research = sheet.getCell(`A${cursor}`);
  research.value = input.researchNote || "(Không có nội dung)";
  research.alignment = { wrapText: true, vertical: "top" };
  research.font = { size: 11 };
  for (let r = cursor; r <= cursor + 3; r++) sheet.getRow(r).height = 20;
  cursor += 5;

  // ── Section 2 ──────────────────────────────────────────────────────────────
  sheet.mergeCells(`A${cursor}:F${cursor}`);
  sheet.getCell(`A${cursor}`).value = "2. Kế hoạch công việc tiếp theo";
  sheet.getCell(`A${cursor}`).font = { bold: true, size: 11 };
  cursor++;

  sheet.mergeCells(`A${cursor}:F${cursor + 3}`);
  const planCell = sheet.getCell(`A${cursor}`);
  planCell.value = input.nextPlan || "(Không có nội dung)";
  planCell.alignment = { wrapText: true, vertical: "top" };
  planCell.font = { size: 11 };
  for (let r = cursor; r <= cursor + 3; r++) sheet.getRow(r).height = 20;
  cursor += 5;

  // ── Section 3 ──────────────────────────────────────────────────────────────
  sheet.mergeCells(`A${cursor}:F${cursor}`);
  sheet.getCell(`A${cursor}`).value = "3. Kiến nghị với Lãnh đạo Công ty:";
  sheet.getCell(`A${cursor}`).font = { bold: true, size: 11 };
  cursor++;

  sheet.mergeCells(`A${cursor}:F${cursor + 1}`);
  const feedbackCell = sheet.getCell(`A${cursor}`);
  feedbackCell.value = input.feedback || "Không";
  feedbackCell.alignment = { wrapText: true, vertical: "top" };
  feedbackCell.font = { size: 11 };
  cursor += 3;

  // ── Signature ──────────────────────────────────────────────────────────────
  sheet.mergeCells(`D${cursor}:F${cursor}`);
  const sigTitleCell = sheet.getCell(`D${cursor}`);
  sigTitleCell.value = "Trung tâm TVGP";
  sigTitleCell.font = { bold: true, size: 11 };
  sigTitleCell.alignment = { horizontal: "center" };
  cursor++;

  sheet.mergeCells(`D${cursor}:F${cursor}`);
  sheet.getCell(`D${cursor}`).value = "(Ký, ghi rõ họ tên)";
  sheet.getCell(`D${cursor}`).font = { italic: true, size: 10, color: { argb: "FF6B7280" } };
  sheet.getCell(`D${cursor}`).alignment = { horizontal: "center" };
  cursor += 4;

  sheet.mergeCells(`D${cursor}:F${cursor}`);
  sheet.getCell(`D${cursor}`).value = "Giám đốc Trung tâm";
  sheet.getCell(`D${cursor}`).font = { bold: true, size: 11 };
  sheet.getCell(`D${cursor}`).alignment = { horizontal: "center" };

  // ── Sheet 2: Nhân sự T1 ─────────────────────────────────────────────────────
  buildPersonnelSheet(wb, `Nhân sự T${input.month1}-${input.year1}`, displayP1, input.month1, input.year1);

  // ── Sheet 3: Nhân sự T2 ─────────────────────────────────────────────────────
  buildPersonnelSheet(wb, `Nhân sự T${input.month2}-${input.year2}`, displayP2, input.month2, input.year2);

  // ── Output ─────────────────────────────────────────────────────────────────
  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

function buildPersonnelSheet(
  wb: ExcelJS.Workbook,
  name: string,
  rows: IPersonnelRow[],
  month: number,
  year: number,
): void {
  const sheet = wb.addWorksheet(name);
  sheet.getColumn(1).width = 30;
  sheet.getColumn(2).width = 16;
  sheet.getColumn(3).width = 16;
  sheet.getColumn(4).width = 14;

  // Title
  sheet.mergeCells("A1:D1");
  const titleCell = sheet.getCell("A1");
  titleCell.value = `Thống kê phân bổ nhân sự T${month}/${year}`;
  titleCell.font = { bold: true, size: 12 };
  titleCell.alignment = { horizontal: "center" };
  sheet.getRow(1).height = 22;

  // Header
  const headers = ["Nhân viên", `Chỉ tiêu (ngày)`, "Thực tế (ngày)", "% Đạt"];
  ["A", "B", "C", "D"].forEach((col, i) => {
    const cell = sheet.getCell(`${col}3`);
    cell.value = headers[i];
    applyHeaderStyle(cell);
  });
  sheet.getRow(3).height = 28;

  // Data
  rows.forEach((row, i) => {
    const r = 4 + i;
    const alt = i % 2 === 1;
    const pct = row.target > 0 ? Math.round((row.actual / row.target) * 100) : 0;
    ["A", "B", "C", "D"].forEach((col, ci) => {
      const cell = sheet.getCell(`${col}${r}`);
      cell.value = ci === 0 ? row.name : ci === 1 ? row.target : ci === 2 ? row.actual : `${pct}%`;
      applyDataStyle(cell, alt);
      if (ci === 0) cell.alignment = { horizontal: "left", wrapText: true, vertical: "middle" };
    });
    sheet.getRow(r).height = 20;
  });

  // Total
  const totR = 4 + rows.length;
  const totTarget = rows.reduce((s, r) => s + r.target, 0);
  const totActual = Math.round(rows.reduce((s, r) => s + r.actual, 0) * 10) / 10;
  const totPct = totTarget > 0 ? Math.round((totActual / totTarget) * 100) : 0;
  const totalData = ["TỔNG", totTarget, totActual, `${totPct}%`];
  ["A", "B", "C", "D"].forEach((col, ci) => {
    const cell = sheet.getCell(`${col}${totR}`);
    cell.value = totalData[ci];
    applyTotalStyle(cell);
  });
  sheet.getRow(totR).height = 22;
}

// ── Service ───────────────────────────────────────────────────────────────────

export default class ExcelExportService {
  private readonly projectRepo: ProjectRepository;
  private readonly worklogRepo: WorklogRepository;
  private readonly deptRepo: DepartmentRepository;

  constructor(context: WebPartContext) {
    this.projectRepo = new ProjectRepository(context);
    this.worklogRepo = new WorklogRepository(context);
    this.deptRepo = new DepartmentRepository(context);
  }

  public async export(input: IExportInput): Promise<void> {
    let filterEmails: string[] | undefined;
    if (input.role === "UnitManager" && input.departmentCode) {
      filterEmails = await this.deptRepo.getEmailsByDeptCode(input.departmentCode);
    }

    const [projectData, personnel1, personnel2] = await Promise.all([
      aggregateProjectData(this.projectRepo, filterEmails),
      aggregatePersonnel(this.worklogRepo, input.year1, input.month1, filterEmails),
      aggregatePersonnel(this.worklogRepo, input.year2, input.month2, filterEmails),
    ]);

    const blob = await buildExcel(
      input,
      projectData.rows,
      projectData.buRows,
      projectData.totalProjects,
      personnel1,
      personnel2,
    );

    const month = input.month1;
    const year = input.year;
    saveAs(blob, `BaoCaoThang_T${month}_${year}.xlsx`);
  }
}
