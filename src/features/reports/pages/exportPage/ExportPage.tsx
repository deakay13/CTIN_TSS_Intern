import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { useNavigate } from "react-router-dom";
import { useToast } from "@core/ui";
import { safeAction } from "@core/helper";
import { useReportContext } from "../../context/ReportContext";
import { SRMRole } from "@core/repositories/DepartmentRepository";
import ExcelExportService from "../../services/ExcelExportService";
import type { IExportInput } from "../../services/ExcelExportService";
import styles from "./ExportPage.module.scss";

interface IExportPageProps {
  context: WebPartContext;
}

const MONTHS = [1,2,3,4,5,6,7,8,9,10,11,12];
const currentYear = new Date().getFullYear();
const YEARS = [currentYear - 1, currentYear, currentYear + 1];

const ExportPage: React.FC<IExportPageProps> = ({ context }) => {
  const navigate = useNavigate();
  const toast = useToast();
  const ctx = useReportContext();

  // Role guard – chỉ UnitManager và Manager mới được xuất báo cáo
  if (ctx.roleResolved && !ctx.canViewDepartment && !ctx.canViewCenter) {
    navigate("/reports", { replace: true });
    return null;
  }

  const now = new Date();
  const isoWeek = getISOWeek(now);

  const [week, setWeek] = React.useState(isoWeek.week);
  const [year, setYear] = React.useState(isoWeek.year);
  const [month1, setMonth1] = React.useState(now.getMonth()); // previous month
  const [month2, setMonth2] = React.useState(now.getMonth() + 1); // current month
  const [year1, setYear1] = React.useState(now.getMonth() === 0 ? currentYear - 1 : currentYear);
  const [year2, setYear2] = React.useState(currentYear);
  const [researchNote, setResearchNote] = React.useState("");
  const [nextPlan, setNextPlan] = React.useState("");
  const [feedback, setFeedback] = React.useState("");
  const [exporting, setExporting] = React.useState(false);

  const serviceRef = React.useRef(new ExcelExportService(context));

  const handleExport = async () => {
    setExporting(true);
    const input: IExportInput = {
      week, year,
      month1: month1 === 0 ? 12 : month1, year1: month1 === 0 ? year1 - 1 : year1,
      month2: month2 > 12 ? 1 : month2, year2: month2 > 12 ? year2 + 1 : year2,
      researchNote, nextPlan, feedback,
      role: ctx.scopeInfo?.role === SRMRole.Manager ? "Manager" : "UnitManager",
      departmentCode: ctx.scopeInfo?.departmentCode,
    };
    const result = await safeAction(() => serviceRef.current.export(input), "Xuất báo cáo Excel");
    if (result.success) {
      toast.success("Đã xuất báo cáo thành công!", { title: "Tải xuống" });
    } else {
      toast.error(result.error, { title: "Xuất thất bại" });
    }
    setExporting(false);
  };

  const roleLabel = ctx.scopeInfo?.role === SRMRole.Manager ? "Trung tâm" : "Phòng";

  return (
    <div className={styles.exportPage}>
      {/* Breadcrumb */}
      <div className={styles.breadcrumb}>
        <button type="button" className={styles.backBtn} onClick={() => navigate("/reports/weekly")}>
          ← Báo cáo tuần
        </button>
        <span className={styles.sep}>›</span>
        <span>Xuất báo cáo tháng</span>
      </div>

      <div className={styles.header}>
        <h2>Xuất báo cáo tháng</h2>
        <p className={styles.subtitle}>Phạm vi: <strong>{roleLabel}</strong></p>
      </div>

      <div className={styles.form}>

        {/* Section 1: Week selection */}
        <div className={styles.section}>
          <div className={styles.sectionTitle}>
            <span className={styles.sectionIcon}>📅</span>
            Kỳ báo cáo
          </div>
          <div className={styles.row}>
            <div className={styles.field}>
              <label className={styles.label}>Tuần báo cáo</label>
              <div className={styles.weekNav}>
                <button
                  type="button"
                  className={styles.navBtn}
                  onClick={() => { const p = prevWeek(week, year); setWeek(p.week); setYear(p.year); }}
                >‹</button>
                <span className={styles.weekLabel}>Tuần {week} / {year}</span>
                <button
                  type="button"
                  className={styles.navBtn}
                  onClick={() => { const n = nextWeek(week, year); setWeek(n.week); setYear(n.year); }}
                >›</button>
              </div>
            </div>
          </div>
        </div>

        {/* Section 2: Personnel comparison months */}
        <div className={styles.section}>
          <div className={styles.sectionTitle}>
            <span className={styles.sectionIcon}>👥</span>
            So sánh nhân sự (2 tháng)
          </div>
          <div className={styles.row}>
            <div className={styles.field}>
              <label className={styles.label}>Tháng thứ nhất</label>
              <div className={styles.monthSelect}>
                <select
                  value={month1}
                  onChange={(e) => setMonth1(Number(e.target.value))}
                  className={styles.select}
                >
                  {MONTHS.map((m) => <option key={m} value={m}>Tháng {m}</option>)}
                </select>
                <select
                  value={year1}
                  onChange={(e) => setYear1(Number(e.target.value))}
                  className={styles.select}
                >
                  {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
              </div>
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Tháng thứ hai</label>
              <div className={styles.monthSelect}>
                <select
                  value={month2}
                  onChange={(e) => setMonth2(Number(e.target.value))}
                  className={styles.select}
                >
                  {MONTHS.map((m) => <option key={m} value={m}>Tháng {m}</option>)}
                </select>
                <select
                  value={year2}
                  onChange={(e) => setYear2(Number(e.target.value))}
                  className={styles.select}
                >
                  {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Section 3: Narrative */}
        <div className={styles.section}>
          <div className={styles.sectionTitle}>
            <span className={styles.sectionIcon}>📝</span>
            Nội dung báo cáo
          </div>

          <div className={styles.field}>
            <label className={styles.label}>
              1.2 – Công tác nghiên cứu giải pháp Do-net
            </label>
            <textarea
              className={styles.textarea}
              rows={4}
              value={researchNote}
              onChange={(e) => setResearchNote(e.target.value)}
              placeholder="Mô tả các công tác nghiên cứu giải pháp trong kỳ..."
            />
          </div>

          <div className={styles.field}>
            <label className={styles.label}>
              2 – Kế hoạch công việc tiếp theo
            </label>
            <textarea
              className={styles.textarea}
              rows={4}
              value={nextPlan}
              onChange={(e) => setNextPlan(e.target.value)}
              placeholder="Mô tả kế hoạch công việc cho kỳ tiếp theo..."
            />
          </div>

          <div className={styles.field}>
            <label className={styles.label}>
              3 – Kiến nghị với Lãnh đạo Công ty
            </label>
            <textarea
              className={styles.textarea}
              rows={3}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="Các kiến nghị (nếu có, để trống nếu không có)..."
            />
          </div>
        </div>

        {/* Action */}
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.cancelBtn}
            onClick={() => navigate("/reports/weekly")}
          >
            Huỷ
          </button>
          <button
            type="button"
            className={styles.exportBtn}
            onClick={handleExport}
            disabled={exporting}
          >
            {exporting ? (
              <span className={styles.spinner}>⏳ Đang xuất...</span>
            ) : (
              <><span>⬇</span> Xuất báo cáo Excel</>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function getISOWeek(date: Date): { week: number; year: number } {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const week1 = new Date(d.getFullYear(), 0, 4);
  const week = 1 + Math.round(((d.getTime() - week1.getTime()) / 86400000 - 3 + ((week1.getDay() + 6) % 7)) / 7);
  return { week, year: d.getFullYear() };
}

function prevWeek(week: number, year: number): { week: number; year: number } {
  if (week <= 1) { return { week: getMaxWeek(year - 1), year: year - 1 }; }
  return { week: week - 1, year };
}

function nextWeek(week: number, year: number): { week: number; year: number } {
  const max = getMaxWeek(year);
  if (week >= max) { return { week: 1, year: year + 1 }; }
  return { week: week + 1, year };
}

function getMaxWeek(year: number): number {
  const dec28 = new Date(year, 11, 28);
  return getISOWeek(dec28).week;
}

export default ExportPage;
