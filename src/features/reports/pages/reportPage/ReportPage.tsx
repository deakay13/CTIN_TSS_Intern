import * as React from "react";
import { useNavigate } from "react-router-dom";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { Icon } from "@fluentui/react/lib/Icon";
import type { IWeeklyReport } from "../../models/IWorklog";
import type { IWorklogScopeInfo, WorklogScope } from "../../services/WorklogService";
import { getCurrentWeek } from "../../services/WeekHelper";
import {
  DataLoader,
  usePagination,
  PaginationControls,
  formControlStyles,
  BackButton,
} from "@core/ui";
import { safeAction, formatEffortDaysFromHours } from "@core/helper";
import { SCOPE_OPTIONS, PAGE_SIZE } from "../../config/constants";
import WeekSelector from "../../components/WeekSelector/WeekSelector";
import EmployeeWorklogPanel from "../../components/EmployeeWorklogPanel/EmployeeWorklogPanel";
import WeeklyReportMobileCard from "../../components/WeeklyReportMobileCard/WeeklyReportMobileCard";
import { useReportContext } from "../../context/ReportContext";
import styles from "./ReportPage.module.scss";

interface IReportPageProps {
  context: WebPartContext;
}

const ReportPage: React.FC<IReportPageProps> = ({ context }) => {
  const ctx = useReportContext();
  const email = ctx.currentUser.email ?? "";
  const initial = getCurrentWeek();
  const navigate = useNavigate();

  const [reports, setReports] = React.useState<IWeeklyReport[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [week, setWeek] = React.useState(initial.week);
  const [year, setYear] = React.useState(initial.year);
  const [viewScope, setViewScope] = React.useState<WorklogScope>("own");
  const [scopeInitialized, setScopeInitialized] = React.useState(false);
  const [selectedReport, setSelectedReport] = React.useState<IWeeklyReport | null>(null);
  const {
    paginatedItems,
    currentPage,
    totalPages,
    pageSize,
    setCurrentPage,
    setPageSize,
  } = usePagination(reports, PAGE_SIZE);

  React.useEffect(() => {
    if (!ctx.roleResolved || scopeInitialized) return;
    setViewScope(ctx.viewScope);
    setScopeInitialized(true);
  }, [ctx.roleResolved, ctx.viewScope, scopeInitialized]);

  React.useEffect(() => {
    if (!ctx.roleResolved || !scopeInitialized || !ctx.scopeInfo) return;
    if (!ctx.canViewDepartment && !ctx.canViewCenter) return;

    const load = async (): Promise<void> => {
      setLoading(true);
      const override: IWorklogScopeInfo = { ...ctx.scopeInfo, scope: viewScope };
      const result = await safeAction(
        () => ctx.service.getWeeklyReports(week, year, email, override),
        "Tải báo cáo",
      );

      if (result.success) {
        setReports(result.data);
      }

      setLoading(false);
    };

    void load();
  }, [
    ctx.roleResolved,
    ctx.scopeInfo,
    ctx.canViewDepartment,
    ctx.canViewCenter,
    ctx.service,
    scopeInitialized,
    week,
    year,
    viewScope,
    email,
  ]);

  const totals = React.useMemo(() => {
    return reports.reduce(
      (acc, report) => ({
        projectCount: acc.projectCount + report.projectCount,
        learningCount: acc.learningCount + report.learningCount,
        seminarCount: acc.seminarCount + report.seminarCount,
        otherCount: acc.otherCount + report.otherCount,
        totalWorklog: acc.totalWorklog + report.totalWorklog,
        projectEffort: acc.projectEffort + report.projectEffort,
        learningEffort: acc.learningEffort + report.learningEffort,
        seminarEffort: acc.seminarEffort + report.seminarEffort,
        otherEffort: acc.otherEffort + report.otherEffort,
        totalEffort: acc.totalEffort + report.totalEffort,
      }),
      {
        projectCount: 0,
        learningCount: 0,
        seminarCount: 0,
        otherCount: 0,
        totalWorklog: 0,
        projectEffort: 0,
        learningEffort: 0,
        seminarEffort: 0,
        otherEffort: 0,
        totalEffort: 0,
      },
    );
  }, [reports]);

  return (
    <DataLoader
      loading={!ctx.roleResolved || !scopeInitialized || loading}
      loadingMessage={!ctx.roleResolved ? "Đang kiểm tra phân quyền..." : "Đang tải báo cáo tuần..."}
      hasAccess={ctx.canViewDepartment || ctx.canViewCenter}
      accessDeniedMessage="Bạn không có quyền xem báo cáo tuần."
      showBackButton={false}
    >
      <div className={styles.reportPageWrap}>
        <div className={styles.headerContainer}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <BackButton label="Quay lại" onClick={() => navigate("/reports")} />
            <h2 style={{ display: "flex", alignItems: "center", gap: 10, margin: 0 }}>
              <Icon iconName="ReportDocument" style={{ fontSize: 22, color: "#006aad" }} />
              Báo cáo tuần
            </h2>
          </div>

          <div className={styles.controls}>
            <WeekSelector
              week={week}
              year={year}
              onChange={(nextWeek, nextYear) => {
                setWeek(nextWeek);
                setYear(nextYear);
                setCurrentPage(1);
              }}
            />

            {(() => {
              const availableOptions = SCOPE_OPTIONS.filter((opt) => {
                if (opt.value === "own") return false;
                if (opt.value === "department") return ctx.canViewDepartment;
                if (opt.value === "center") return ctx.canViewCenter;
                return false;
              });

              if (availableOptions.length <= 1) return null;

              return (
                <div className={styles.scopeBar}>
                  {availableOptions.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`${styles.scopeBtn} ${viewScope === opt.value ? styles.scopeActive : ""}`}
                      onClick={() => {
                        setViewScope(opt.value as WorklogScope);
                        setCurrentPage(1);
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              );
            })()}

            <button
              type="button"
              className={formControlStyles.buttonSecondary}
              onClick={() => navigate("/reports/export")}
              title="Xuất báo cáo tháng (.xlsx)"
            >
              <Icon iconName="ExcelDocument" style={{ marginRight: 6 }} />
              Xuất báo cáo
            </button>
          </div>
        </div>

        <div className={styles.summaryGrid}>
          <div className={styles.summaryCard}>
            <span className={styles.summaryLabel}>Tổng nhân sự</span>
            <span className={styles.summaryValue}>{reports.length}</span>
          </div>
          <div className={`${styles.summaryCard} ${styles.cardProject}`}>
            <span className={styles.summaryLabel}>Dự án</span>
            <span className={styles.summaryValue}>{totals.projectCount}</span>
          </div>
          <div className={`${styles.summaryCard} ${styles.cardLearning}`}>
            <span className={styles.summaryLabel}>Học tập</span>
            <span className={styles.summaryValue}>{totals.learningCount}</span>
          </div>
          <div className={`${styles.summaryCard} ${styles.cardSeminar}`}>
            <span className={styles.summaryLabel}>Hội thảo</span>
            <span className={styles.summaryValue}>{totals.seminarCount}</span>
          </div>
          <div className={`${styles.summaryCard} ${styles.cardOther}`}>
            <span className={styles.summaryLabel}>Khác</span>
            <span className={styles.summaryValue}>{totals.otherCount}</span>
          </div>
          <div className={styles.summaryCard}>
            <span className={styles.summaryLabel}>Tổng effort</span>
            <span className={styles.summaryValue}>{formatEffortDaysFromHours(totals.totalEffort)} ngày</span>
          </div>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.reportTable}>
            <thead>
              <tr>
                <th rowSpan={2} className={styles.thFixed}>Tuần</th>
                <th rowSpan={2} className={styles.thFixed}>Nhân viên</th>
                <th colSpan={5} className={styles.thGroup}>Tổng số công việc thực hiện</th>
                <th colSpan={5} className={styles.thGroup}>Tổng thời gian thực hiện (ngày)</th>
              </tr>
              <tr>
                <th>Dự án</th>
                <th>Học tập</th>
                <th>Hội thảo</th>
                <th>Khác</th>
                <th className={styles.thTotal}>Tổng</th>
                <th>Dự án</th>
                <th>Học tập</th>
                <th>Hội thảo</th>
                <th>Khác</th>
                <th className={styles.thTotal}>Tổng</th>
              </tr>
            </thead>
            <tbody>
              {paginatedItems.length === 0 && (
                <tr>
                  <td colSpan={12} style={{ padding: 40, textAlign: "center", color: "#9ca3af" }}>
                    Chưa có dữ liệu báo cáo cho tuần này.
                  </td>
                </tr>
              )}
              {paginatedItems.map((report) => (
                <tr
                  key={report.id}
                  className={styles.dataRow}
                  onClick={() => setSelectedReport(report)}
                >
                  <td>{report.week}</td>
                  <td className={styles.tdName}>{report.employeeName}</td>
                  <td>{report.projectCount}</td>
                  <td>{report.learningCount}</td>
                  <td>{report.seminarCount}</td>
                  <td>{report.otherCount}</td>
                  <td className={styles.tdTotal}><strong>{report.totalWorklog}</strong></td>
                  <td>{formatEffortDaysFromHours(report.projectEffort)}</td>
                  <td>{formatEffortDaysFromHours(report.learningEffort)}</td>
                  <td>{formatEffortDaysFromHours(report.seminarEffort)}</td>
                  <td>{formatEffortDaysFromHours(report.otherEffort)}</td>
                  <td className={styles.tdTotal}><strong>{formatEffortDaysFromHours(report.totalEffort)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className={styles.mobileList}>
          {paginatedItems.length === 0 && (
            <div style={{ padding: 40, textAlign: "center", color: "#9ca3af" }}>
              Chưa có báo cáo nào cho tuần này.
            </div>
          )}
          {paginatedItems.map((report) => (
            <WeeklyReportMobileCard
              key={report.id}
              report={report}
              onClick={() => setSelectedReport(report)}
            />
          ))}
        </div>

        <PaginationControls
          currentPage={currentPage}
          totalPages={totalPages}
          pageSize={pageSize}
          totalItems={reports.length}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />

        <EmployeeWorklogPanel
          isOpen={!!selectedReport}
          onClose={() => setSelectedReport(null)}
          report={selectedReport}
          context={context}
        />
      </div>
    </DataLoader>
  );
};

export default ReportPage;
