import type { WebPartContext } from "@microsoft/sp-webpart-base";
import * as XlsxPopulate from "xlsx-populate";
import { saveAs } from "file-saver";

// We keep require declared if ever needed elsewhere, or remove it.
declare const require: any;

import ProjectRepository from "@features/projects/repositories/ProjectRepository";
import type { IProject } from "@features/projects/models/IProject";
import WorklogRepository from "../repositories/WorklogRepository";
import DepartmentRepository from "@core/repositories/DepartmentRepository";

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
  label: string;          // Milestone title
  inProgress: number;     // Đang thực hiện
  completed: number;      // Hoàn thành
  paused: number;         // Tạm hoãn
  cancelled: number;      // Hủy bỏ
  total: number;
}

interface IBURow {
  bu: string;
  count: number;
}

interface IPersonnelRow {
  name: string;
  target: number;   // Số ngày công chuẩn tháng
  actual: number;   // Effort thực tế từ worklog
}

// ── Helpers ───────────────────────────────────────────────────────────────────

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
  // ISO week: week 1 = first week containing Thursday
  const jan4 = new Date(year, 0, 4);
  const jan4Day = jan4.getDay() || 7;
  const monday = new Date(jan4);
  monday.setDate(jan4.getDate() - jan4Day + 1 + (week - 1) * 7);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return { start: monday, end: sunday };
}

// Normalize status title to standard key
function normalizeStatus(title?: string): "inProgress" | "completed" | "paused" | "cancelled" | null {
  if (!title) return null;
  const t = title.toLowerCase();
  if (t.includes("đang") || t.includes("thực hiện")) return "inProgress";
  if (t.includes("hoàn thành")) return "completed";
  if (t.includes("tạm") || t.includes("hoãn") || t.includes("dừng")) return "paused";
  if (t.includes("hủy") || t.includes("huy") || t.includes("cancel")) return "cancelled";
  return "inProgress"; // default
}

// ── Aggregate ─────────────────────────────────────────────────────────────────

async function aggregateProjectData(
  projectRepo: ProjectRepository,
  filterEmails?: string[],
): Promise<{ rows: IProjectRow[]; buRows: IBURow[]; totalProjects: number }> {
  // Manager (filterEmails=undefined) → getAll(), thấy toàn bộ
  // UnitManager (filterEmails=string[]) → getProjectsByScope("department") → Two-pass fetch, chỉ lấy dự án của phòng
  let active: IProject[];
  if (filterEmails && filterEmails.length > 0) {
    active = await projectRepo.getProjectsByScope("department", filterEmails[0], filterEmails);
  } else {
    active = (await projectRepo.getAll()).filter((p) => !p.isDeleted);
  }

  // Collect unique milestones
  const milestoneMap = new Map<string, IProjectRow>();
  const buMap = new Map<string, number>();

  for (const p of active) {
    const milestone = p.milestoneTitle || "Khác";
    const status = normalizeStatus(p.statusTitle);

    if (!milestoneMap.has(milestone)) {
      milestoneMap.set(milestone, { label: milestone, inProgress: 0, completed: 0, paused: 0, cancelled: 0, total: 0 });
    }
    const row = milestoneMap.get(milestone)!;
    if (status === "inProgress") row.inProgress++;
    else if (status === "completed") row.completed++;
    else if (status === "paused") row.paused++;
    else if (status === "cancelled") row.cancelled++;
    row.total++;

    // BU breakdown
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
  // Get all worklogs for this month (week by week)
  const WEEKS_IN_MONTH = 5;
  const allWorklogs: any[] = [];
  try {
    const allYearWorklogs = await worklogRepo.getByYear(year);
    for (const wl of allYearWorklogs) {
      if (wl.year !== year) continue; // safety check
      const { start } = getWeekBounds(wl.week, wl.year);
      // Only include worklogs whose week starts in the requested month/year
      if (start.getFullYear() === year && start.getMonth() + 1 === month) {
        allWorklogs.push(wl);
      }
    }
  } catch (err) {
    console.warn("Failed to fetch year worklogs for personnel aggregation", err);
  }
  void WEEKS_IN_MONTH; // suppress unused

  // Group by employee
  const empMap = new Map<string, { name: string; effort: number }>();
  for (const wl of allWorklogs) {
    const email = wl.employeeEmail.toLowerCase();
    // Skip if filtering and email not in department
    if (filterEmails && !filterEmails.includes(email)) continue;
    if (!empMap.has(email)) empMap.set(email, { name: wl.employeeName || email, effort: 0 });
    const entry = empMap.get(email)!;
    entry.effort += wl.effort || 0;
  }

  return Array.from(empMap.values()).map(({ name, effort }) => ({
    name,
    target,
    actual: Math.round(effort * 10) / 10,
  }));
}

// ── Excel Builder ──────────────────────────────────────────────────────────────

async function buildExcel(
  input: IExportInput,
  projectRows: IProjectRow[],
  buRows: IBURow[],
  totalProjects: number,
  personnel1: IPersonnelRow[],
  personnel2: IPersonnelRow[],
): Promise<Blob> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const wb = await (XlsxPopulate as any).fromBlankAsync();

  // ── Sheet 1: BÁO CÁO ──────────────────────────────────────────────────────
  const sheet = wb.sheet(0).name("BÁO CÁO");

  const HEADER_COLOR = "1F5C2E";  // Dark green
  const HEADER2_COLOR = "2D7A3A"; // Mid green
  const ALT_ROW_COLOR = "E8F5E9"; // Light green
  const WHITE = "FFFFFF";
  const TOTAL_COLOR = "C8E6C9";

  // Helper: set cell value + style
  const c = (row: number, col: string) => sheet.cell(`${col}${row}`);
  const style = (cell: any, opts: {
    bold?: boolean; fontSize?: number; color?: string; bg?: string;
    align?: string; valign?: string; wrap?: boolean; italic?: boolean;
  }) => {
    if (opts.bold !== undefined) cell.style("bold", opts.bold);
    if (opts.fontSize) cell.style("fontSize", opts.fontSize);
    if (opts.color) cell.style("fontColor", opts.color);
    if (opts.bg) cell.style("fill", opts.bg);
    if (opts.align) cell.style("horizontalAlignment", opts.align);
    if (opts.valign) cell.style("verticalAlignment", opts.valign);
    if (opts.wrap !== undefined) cell.style("wrapText", opts.wrap);
    if (opts.italic !== undefined) cell.style("italic", opts.italic);
    return cell;
  };

  // Column widths
  sheet.column("A").width(30);
  sheet.column("B").width(18);
  sheet.column("C").width(18);
  sheet.column("D").width(18);
  sheet.column("E").width(18);
  sheet.column("F").width(14);

  // ── Header block ──────────────────────────────────────────────────────────
  sheet.range("A1:C1").merged(true).value("CÔNG TY CỔ PHẦN VIỄN THÔNG - TIN HỌC BƯU ĐIỆN");
  style(c(1, "A"), { bold: true, align: "center" });
  sheet.range("A2:C2").merged(true).value("TRUNG TÂM TỬ VẤN GIẢI PHÁP");
  style(c(2, "A"), { bold: true, align: "center" });

  sheet.range("D1:F1").merged(true).value("CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM");
  style(c(1, "D"), { bold: true, align: "center" });
  sheet.range("D2:F2").merged(true).value("Độc lập - Tự do - Hạnh phúc");
  style(c(2, "D"), { align: "center", italic: true });

  const reportMonth = Math.ceil((input.week * 7) / (new Date(input.year, 1, 28).getDate() + 3));
  const monthLabel = `Tháng ${reportMonth}/${input.year}`;

  sheet.range("A4:F4").merged(true).value("BÁO CÁO");
  style(c(4, "A"), { bold: true, fontSize: 14, align: "center" });

  sheet.range("A5:F5").merged(true).value(`V/v: Công nghệ, kỹ thuật, tình hình thực hiện từ và các dự án (${monthLabel})`);
  style(c(5, "A"), { italic: true, align: "center" });

  // ── Section 1: Project Status ──────────────────────────────────────────────
  sheet.range("A7:F7").merged(true).value(`1. Những công việc đơn vị đã làm – Tư vấn, hỗ trợ và lưu thực hiện các dự án`);
  style(c(7, "A"), { bold: true });

  sheet.range("A8:F8").merged(true).value(
    `Trong ${monthLabel}, Trung tâm TVGP đã thực hiện tổng cộng: ${totalProjects} dự án.`
  );

  // Table header
  const tHeaders = ["Trạng thái dự án", "Đang thực hiện", "Hoàn thành", "Tạm hoãn/Hủy", "Tổng"];
  ["A", "B", "C", "D", "E"].forEach((col, i) => {
    style(c(10, col), { bold: true, bg: HEADER_COLOR, color: WHITE, align: "center", wrap: true });
    c(10, col).value(tHeaders[i]);
  });

  // Data rows
  const statusRows = projectRows.length > 0 ? projectRows : [
    { label: "Hỗ trợ triển khai", inProgress: 0, completed: 0, paused: 0, cancelled: 0, total: 0 },
    { label: "Triển khai", inProgress: 0, completed: 0, paused: 0, cancelled: 0, total: 0 },
    { label: "Tư vấn", inProgress: 0, completed: 0, paused: 0, cancelled: 0, total: 0 },
    { label: "Làm thêm", inProgress: 0, completed: 0, paused: 0, cancelled: 0, total: 0 },
  ];

  statusRows.forEach((row, i) => {
    const r = 11 + i;
    const bg = i % 2 === 0 ? WHITE : ALT_ROW_COLOR;
    c(r, "A").value(row.label); style(c(r, "A"), { bg, wrap: true });
    c(r, "B").value(row.inProgress); style(c(r, "B"), { bg, align: "center" });
    c(r, "C").value(row.completed); style(c(r, "C"), { bg, align: "center" });
    c(r, "D").value(row.paused + row.cancelled); style(c(r, "D"), { bg, align: "center" });
    c(r, "E").value(row.total); style(c(r, "E"), { bg: TOTAL_COLOR, align: "center", bold: true });
  });

  // Total row
  const totalRow = 11 + statusRows.length;
  c(totalRow, "A").value("TỔNG"); style(c(totalRow, "A"), { bold: true, bg: HEADER2_COLOR, color: WHITE });
  const sumIP = statusRows.reduce((s, r) => s + r.inProgress, 0);
  const sumCo = statusRows.reduce((s, r) => s + r.completed, 0);
  const sumPa = statusRows.reduce((s, r) => s + r.paused + r.cancelled, 0);
  c(totalRow, "B").value(sumIP); style(c(totalRow, "B"), { bold: true, bg: HEADER2_COLOR, color: WHITE, align: "center" });
  c(totalRow, "C").value(sumCo); style(c(totalRow, "C"), { bold: true, bg: HEADER2_COLOR, color: WHITE, align: "center" });
  c(totalRow, "D").value(sumPa); style(c(totalRow, "D"), { bold: true, bg: HEADER2_COLOR, color: WHITE, align: "center" });
  c(totalRow, "E").value(totalProjects); style(c(totalRow, "E"), { bold: true, bg: HEADER2_COLOR, color: WHITE, align: "center" });

  // ── Section: BU breakdown (below project table) ────────────────────────────
  const buStart = totalRow + 2;
  c(buStart, "A").value("Phân bổ nguồn lực theo đơn vị (BU):"); style(c(buStart, "A"), { bold: true });
  c(buStart + 1, "A").value("Đơn vị"); style(c(buStart + 1, "A"), { bold: true, bg: HEADER_COLOR, color: WHITE, align: "center" });
  c(buStart + 1, "B").value("Số dự án"); style(c(buStart + 1, "B"), { bold: true, bg: HEADER_COLOR, color: WHITE, align: "center" });

  buRows.forEach((row, i) => {
    const r = buStart + 2 + i;
    const bg = i % 2 === 0 ? WHITE : ALT_ROW_COLOR;
    c(r, "A").value(row.bu); style(c(r, "A"), { bg });
    c(r, "B").value(row.count); style(c(r, "B"), { bg, align: "center" });
  });

  // ── Section 1.2 ────────────────────────────────────────────────────────────
  const sec12Start = buStart + 2 + buRows.length + 2;
  sheet.range(`A${sec12Start}:F${sec12Start}`).merged(true)
    .value("1.2. Công tác nghiên cứu giải pháp Do-net");
  style(c(sec12Start, "A"), { bold: true });

  sheet.range(`A${sec12Start + 1}:F${sec12Start + 4}`).merged(true)
    .value(input.researchNote || "(Không có nội dung)");
  style(c(sec12Start + 1, "A"), { wrap: true, valign: "top" });
  sheet.row(sec12Start + 1).height(80);

  // ── Section 2 ──────────────────────────────────────────────────────────────
  const sec2Start = sec12Start + 6;
  sheet.range(`A${sec2Start}:F${sec2Start}`).merged(true)
    .value("2. Kế hoạch công việc tiếp theo");
  style(c(sec2Start, "A"), { bold: true });

  sheet.range(`A${sec2Start + 1}:F${sec2Start + 4}`).merged(true)
    .value(input.nextPlan || "(Không có nội dung)");
  style(c(sec2Start + 1, "A"), { wrap: true, valign: "top" });
  sheet.row(sec2Start + 1).height(80);

  // ── Section 3 ──────────────────────────────────────────────────────────────
  const sec3Start = sec2Start + 6;
  sheet.range(`A${sec3Start}:F${sec3Start}`).merged(true)
    .value("3. Kiến nghị với Lãnh đạo Công ty");
  style(c(sec3Start, "A"), { bold: true });

  sheet.range(`A${sec3Start + 1}:F${sec3Start + 2}`).merged(true)
    .value(input.feedback || "Không");
  style(c(sec3Start + 1, "A"), { wrap: true, valign: "top" });

  // Signature
  const sigRow = sec3Start + 4;
  sheet.range(`D${sigRow}:F${sigRow}`).merged(true).value("Trung tâm TVGP");
  style(c(sigRow, "D"), { bold: true, align: "center" });

  // ── Sheet 2: DATA – Nhân sự tháng 1 ───────────────────────────────────────
  const s1Name = `Nhân sự T${input.month1}-${input.year1}`;
  wb.addSheet(s1Name);
  buildPersonnelSheet(wb.sheet(s1Name), personnel1, input.month1, input.year1, HEADER_COLOR, HEADER2_COLOR, ALT_ROW_COLOR, WHITE, TOTAL_COLOR);

  // ── Sheet 3: DATA – Nhân sự tháng 2 ───────────────────────────────────────
  const s2Name = `Nhân sự T${input.month2}-${input.year2}`;
  wb.addSheet(s2Name);
  buildPersonnelSheet(wb.sheet(s2Name), personnel2, input.month2, input.year2, HEADER_COLOR, HEADER2_COLOR, ALT_ROW_COLOR, WHITE, TOTAL_COLOR);

  // ── Output ────────────────────────────────────────────────────────────────
  const buffer = await wb.outputAsync();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

function buildPersonnelSheet(
  sheet: any,
  rows: IPersonnelRow[],
  month: number,
  year: number,
  HEADER_COLOR: string,
  HEADER2_COLOR: string,
  ALT_ROW_COLOR: string,
  WHITE: string,
  TOTAL_COLOR: string,
): void {
  const c = (row: number, col: string) => sheet.cell(`${col}${row}`);
  const s = (cell: any, opts: any) => {
    if (opts.bold !== undefined) cell.style("bold", opts.bold);
    if (opts.bg) cell.style("fill", opts.bg);
    if (opts.color) cell.style("fontColor", opts.color);
    if (opts.align) cell.style("horizontalAlignment", opts.align);
    if (opts.wrap !== undefined) cell.style("wrapText", opts.wrap);
    return cell;
  };

  sheet.column("A").width(30);
  sheet.column("B").width(16);
  sheet.column("C").width(16);
  sheet.column("D").width(16);

  // Title
  sheet.range("A1:D1").merged(true).value(`Thống kê phân bổ nhân sự T${month}/${year}`);
  s(c(1, "A"), { bold: true });

  // Header
  s(c(3, "A"), { bold: true, bg: HEADER_COLOR, color: WHITE, align: "center" }).value("Nhân viên");
  s(c(3, "B"), { bold: true, bg: HEADER_COLOR, color: WHITE, align: "center" }).value(`Chỉ tiêu (ngày)`);
  s(c(3, "C"), { bold: true, bg: HEADER_COLOR, color: WHITE, align: "center" }).value("Thực tế (ngày)");
  s(c(3, "D"), { bold: true, bg: HEADER_COLOR, color: WHITE, align: "center" }).value("% Đạt");

  const displayRows = rows.length > 0 ? rows : [{ name: "(Chưa có dữ liệu)", target: 0, actual: 0 }];

  displayRows.forEach((row, i) => {
    const r = 4 + i;
    const bg = i % 2 === 0 ? WHITE : ALT_ROW_COLOR;
    const pct = row.target > 0 ? Math.round((row.actual / row.target) * 100) : 0;
    s(c(r, "A"), { bg, wrap: true }).value(row.name);
    s(c(r, "B"), { bg, align: "center" }).value(row.target);
    s(c(r, "C"), { bg, align: "center" }).value(row.actual);
    s(c(r, "D"), { bg, align: "center" }).value(`${pct}%`);
  });

  // Total
  const totR = 4 + displayRows.length;
  const totTarget = displayRows.reduce((s, r) => s + r.target, 0);
  const totActual = displayRows.reduce((s, r) => s + r.actual, 0);
  s(c(totR, "A"), { bold: true, bg: HEADER2_COLOR, color: WHITE }).value("TỔNG");
  s(c(totR, "B"), { bold: true, bg: TOTAL_COLOR, align: "center" }).value(totTarget);
  s(c(totR, "C"), { bold: true, bg: TOTAL_COLOR, align: "center" }).value(Math.round(totActual * 10) / 10);
  const totPct = totTarget > 0 ? Math.round((totActual / totTarget) * 100) : 0;
  s(c(totR, "D"), { bold: true, bg: TOTAL_COLOR, align: "center" }).value(`${totPct}%`);
}

// ── Service Export ─────────────────────────────────────────────────────────────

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
    // Resolve department emails for filtering (UnitManager only)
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

    // Download
    const month = input.month1;
    const year = input.year;
    saveAs(blob, `BaoCaoThang_T${month}_${year}.xlsx`);
  }
}
