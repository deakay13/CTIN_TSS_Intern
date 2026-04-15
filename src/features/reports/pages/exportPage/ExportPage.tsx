import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { useNavigate } from "react-router-dom";
import { useToast, BackButton, DataLoader } from "@core/ui";
import { safeAction } from "@core/helper";
import { useReportContext } from "../../context/ReportContext";
import { SRMRole } from "@core/repositories/DepartmentRepository";
import ExcelExportService from "../../services/ExcelExportService";
import type { IExportInput } from "../../services/ExcelExportService";
import styles from "./ExportPage.module.scss";

interface IExportPageProps {
  context: WebPartContext;
}

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const currentYear = new Date().getFullYear();
const YEARS = [currentYear - 1, currentYear, currentYear + 1];

const ExportPage: React.FC<IExportPageProps> = ({ context }) => {
  const navigate = useNavigate();
  const toast = useToast();
  const ctx = useReportContext();

  const now = new Date();
  const isoWeek = getISOWeek(now);
  const currentMonth = now.getMonth() + 1;
  const previousMonth = currentMonth === 1 ? 12 : currentMonth - 1;
  const previousMonthYear = currentMonth === 1 ? now.getFullYear() - 1 : now.getFullYear();

  const [week, setWeek] = React.useState(isoWeek.week);
  const [year, setYear] = React.useState(isoWeek.year);
  const [month1, setMonth1] = React.useState(previousMonth);
  const [month2, setMonth2] = React.useState(currentMonth);
  const [year1, setYear1] = React.useState(previousMonthYear);
  const [year2, setYear2] = React.useState(now.getFullYear());
  const [researchNote, setResearchNote] = React.useState("");
  const [nextPlan, setNextPlan] = React.useState("");
  const [feedback, setFeedback] = React.useState("");
  const [exporting, setExporting] = React.useState(false);

  const serviceRef = React.useRef(new ExcelExportService(context));

  const handleExport = async (): Promise<void> => {
    setExporting(true);

    const input: IExportInput = {
      week,
      year,
      month1,
      year1,
      month2,
      year2,
      researchNote,
      nextPlan,
      feedback,
      role: ctx.scopeInfo?.role === SRMRole.Manager ? "Manager" : "UnitManager",
      departmentCode: ctx.scopeInfo?.departmentCode,
    };

    const result = await safeAction(
      () => serviceRef.current.export(input),
      "Xuất báo cáo Excel",
    );

    if (result.success) {
      toast.success("Đã xuất báo cáo thành công!", { title: "Tải xuống" });
    } else {
      toast.error(result.error, { title: "Xuất thất bại" });
    }

    setExporting(false);
  };

  const roleLabel = ctx.scopeInfo?.role === SRMRole.Manager ? "Trung tâm" : "Phòng";

  return (
    <DataLoader
      loading={!ctx.roleResolved}
      loadingMessage="Đang kiểm tra phân quyền..."
      hasAccess={ctx.canViewDepartment || ctx.canViewCenter}
      accessDeniedMessage="Bạn không có quyền xuất báo cáo tháng."
      showBackButton={false}
    >
      <div className={styles.exportPage}>
        <div className={styles.header}>
          <BackButton label="Quay lại" onClick={() => navigate("/reports/weekly")} />
          <div>
            <h2>Xuất báo cáo tháng</h2>
            <p className={styles.subtitle}>Phạm vi: <strong>{roleLabel}</strong></p>
          </div>
        </div>

        <div className={styles.form}>
          <div className={styles.section}>
            <div className={styles.sectionTitle}>
              <span className={styles.sectionIcon}>📄</span>
              Kỳ báo cáo
            </div>
            <div className={styles.row}>
              <div className={styles.field}>
                <label className={styles.label}>Tuần báo cáo</label>
                <div className={styles.weekNav}>
                  <button
                    type="button"
                    className={styles.navBtn}
                    onClick={() => {
                      const prev = prevWeek(week, year);
                      setWeek(prev.week);
                      setYear(prev.year);
                    }}
                  >
                    ‹
                  </button>
                  <span className={styles.weekLabel}>Tuần {week} / {year}</span>
                  <button
                    type="button"
                    className={styles.navBtn}
                    onClick={() => {
                      const next = nextWeek(week, year);
                      setWeek(next.week);
                      setYear(next.year);
                    }}
                  >
                    ›
                  </button>
                </div>
              </div>
            </div>
          </div>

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
                    {MONTHS.map((month) => (
                      <option key={month} value={month}>Tháng {month}</option>
                    ))}
                  </select>
                  <select
                    value={year1}
                    onChange={(e) => setYear1(Number(e.target.value))}
                    className={styles.select}
                  >
                    {YEARS.map((optionYear) => (
                      <option key={optionYear} value={optionYear}>{optionYear}</option>
                    ))}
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
                    {MONTHS.map((month) => (
                      <option key={month} value={month}>Tháng {month}</option>
                    ))}
                  </select>
                  <select
                    value={year2}
                    onChange={(e) => setYear2(Number(e.target.value))}
                    className={styles.select}
                  >
                    {YEARS.map((optionYear) => (
                      <option key={optionYear} value={optionYear}>{optionYear}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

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
    </DataLoader>
  );
};

function getISOWeek(date: Date): { week: number; year: number } {
  const normalizedDate = new Date(date);
  normalizedDate.setHours(0, 0, 0, 0);
  normalizedDate.setDate(normalizedDate.getDate() + 3 - ((normalizedDate.getDay() + 6) % 7));
  const week1 = new Date(normalizedDate.getFullYear(), 0, 4);
  const week =
    1 +
    Math.round(
      ((normalizedDate.getTime() - week1.getTime()) / 86400000 - 3 + ((week1.getDay() + 6) % 7)) / 7,
    );

  return { week, year: normalizedDate.getFullYear() };
}

function prevWeek(week: number, year: number): { week: number; year: number } {
  if (week <= 1) {
    return { week: getMaxWeek(year - 1), year: year - 1 };
  }

  return { week: week - 1, year };
}

function nextWeek(week: number, year: number): { week: number; year: number } {
  const maxWeek = getMaxWeek(year);
  if (week >= maxWeek) {
    return { week: 1, year: year + 1 };
  }

  return { week: week + 1, year };
}

function getMaxWeek(year: number): number {
  const dec28 = new Date(year, 11, 28);
  return getISOWeek(dec28).week;
}

export default ExportPage;
