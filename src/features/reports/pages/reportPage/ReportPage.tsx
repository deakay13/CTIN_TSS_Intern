import * as React from "react";
import { useNavigate } from "react-router-dom";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { Icon } from "@fluentui/react/lib/Icon";
import type { IWeeklyReport } from "../../models/IWorklog";
import WorklogRepository from "../../repositories/WorklogRepository";
import PlanRepository from "../../repositories/PlanRepository";
import WeeklyReportRepository from "../../repositories/WeeklyReportRepository";
import WorklogService from "../../services/WorklogService";
import type { IWorklogScopeInfo, WorklogScope } from "../../services/WorklogService";
import DepartmentRepository from "@core/repositories/DepartmentRepository";
import { SRMRole } from "@core/repositories/DepartmentRepository";
import { getCurrentWeek } from "../../services/WeekHelper";
import {
  usePagination,
  PaginationControls,
  formControlStyles,
  BackButton,
} from "@core/ui";
import { safeAction, createLogger } from "@core/helper";
import { SCOPE_OPTIONS, PAGE_SIZE } from "../../config/constants";
import WeekSelector from "../../components/WeekSelector/WeekSelector";
import EmployeeWorklogPanel from "../../components/EmployeeWorklogPanel/EmployeeWorklogPanel";
import WeeklyReportMobileCard from "../../components/WeeklyReportMobileCard/WeeklyReportMobileCard";
import styles from "./ReportPage.module.scss";

function useIsMobile(breakpoint = 768): boolean {
  const [isMobile, setIsMobile] = React.useState(window.innerWidth <= breakpoint);
  React.useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= breakpoint);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [breakpoint]);
  return isMobile;
}

const logger = createLogger("ReportPage");

interface IReportPageProps {
  context: WebPartContext;
}

const ReportPage: React.FC<IReportPageProps> = ({ context }) => {
  const email = context.pageContext.user?.email || "";
  const initial = getCurrentWeek();
  const navigate = useNavigate();
  const isMobile = useIsMobile();

  const serviceRef = React.useRef<WorklogService>();
  const [reports, setReports] = React.useState<IWeeklyReport[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [roleResolved, setRoleResolved] = React.useState(false);
  const [accessDenied, setAccessDenied] = React.useState(false);
  const [week, setWeek] = React.useState(initial.week);
  const [year, setYear] = React.useState(initial.year);
  const [viewScope, setViewScope] = React.useState<WorklogScope>("own");
  const [scopeInfo, setScopeInfo] = React.useState<IWorklogScopeInfo | null>(null);
  const [selectedReport, setSelectedReport] = React.useState<IWeeklyReport | null>(null);
  const {
    paginatedItems,
    currentPage,
    totalPages,
    pageSize,
    setCurrentPage,
    setPageSize,
  } = usePagination(reports, PAGE_SIZE);

  // Init service
  React.useEffect(() => {
    const deptRepo = new DepartmentRepository(context);
    serviceRef.current = new WorklogService(
      new WorklogRepository(context),
      new PlanRepository(context),
      new WeeklyReportRepository(context),
      deptRepo,
    );

    void deptRepo.getUserSRMRole(email).then(async (role) => {
      // Use Case Diagram: chỉ UnitManager và Manager được xem Weekly Report
      // Employee bị redirect về danh sách worklog
      if (role === SRMRole.Employee) {
        setAccessDenied(true);
        setRoleResolved(true);
        navigate("/reports", { replace: true });
        return;
      }

      const info: IWorklogScopeInfo = { role, scope: "own" };
      if (role === SRMRole.Manager) {
        info.scope = "center";
        setViewScope("center");
      } else if (role === SRMRole.UnitManager) {
        const profile = await deptRepo.getEmployeeProfile(email);
        info.scope = "department";
        info.departmentCode = profile?.deptCode;
        setViewScope("department");
      }
      setScopeInfo(info);
      setRoleResolved(true);
    });
  }, []);

  // Load reports
  React.useEffect(() => {
    if (!scopeInfo || !serviceRef.current) return;
    const load = async (): Promise<void> => {
      setLoading(true);
      const override: IWorklogScopeInfo = { ...scopeInfo, scope: viewScope };
      const result = await safeAction(
        () => serviceRef.current!.getWeeklyReports(week, year, email, override),
        "Tải báo cáo",
      );
      if (result.success) setReports(result.data);
      setLoading(false);
    };
    void load();
  }, [scopeInfo, week, year, viewScope]);

  const isManager = scopeInfo?.role === SRMRole.Manager;
  const isUnitManager = scopeInfo?.role === SRMRole.UnitManager;
  
  const canViewDepartment =
    isUnitManager ||
    (isManager &&
      !!scopeInfo?.departmentCode &&
      scopeInfo.departmentCode.toUpperCase() !== "TVGP");

  // Totals
  const totals = React.useMemo(() => {
    return reports.reduce(
      (acc, r) => ({
        projectCount: acc.projectCount + r.projectCount,
        learningCount: acc.learningCount + r.learningCount,
        seminarCount: acc.seminarCount + r.seminarCount,
        otherCount: acc.otherCount + r.otherCount,
        totalWorklog: acc.totalWorklog + r.totalWorklog,
        projectEffort: acc.projectEffort + r.projectEffort,
        learningEffort: acc.learningEffort + r.learningEffort,
        seminarEffort: acc.seminarEffort + r.seminarEffort,
        otherEffort: acc.otherEffort + r.otherEffort,
        totalEffort: acc.totalEffort + r.totalEffort,
      }),
      {
        projectCount: 0, learningCount: 0, seminarCount: 0, otherCount: 0, totalWorklog: 0,
        projectEffort: 0, learningEffort: 0, seminarEffort: 0, otherEffort: 0, totalEffort: 0,
      },
    );
  }, [reports]);

  // Guard: không render content khi chưa resolve role hoặc bị từ chối
  if (!roleResolved || accessDenied) return null;

  return (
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
            onChange={(w, y) => {
              setWeek(w);
              setYear(y);
              setCurrentPage(1);
            }}
          />

          {(() => {
            const availableOptions = SCOPE_OPTIONS.filter((opt) => {
              if (opt.value === "department") return canViewDepartment;
              if (opt.value === "center") return isManager;
              return true;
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

      {/* ── Summary cards ── */}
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
          <span className={styles.summaryValue}>{totals.totalEffort} ngày</span>
        </div>
      </div>

      {/* ── Grouped-header Table ── */}
      <div className={styles.tableWrap}>
        <table className={styles.reportTable}>
          <thead>
            <tr>
              <th rowSpan={2} className={styles.thFixed}>Tuần</th>
              <th rowSpan={2} className={styles.thFixed}>Nhân viên</th>
              <th colSpan={5} className={styles.thGroup}>Tổng số công việc thực hiện</th>
              <th colSpan={5} className={styles.thGroup}>Tổng thời gian thực hiện</th>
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
            {loading && (
              [...Array(5)].map((_, i) => (
                <tr key={i} className={styles.skeletonRow}>
                  {[...Array(12)].map((__, j) => (
                    <td key={j}><div className={styles.skeletonCell} /></td>
                  ))}
                </tr>
              ))
            )}
            {!loading && paginatedItems.length === 0 && (
              <tr>
                <td colSpan={12} style={{ padding: 40, textAlign: "center", color: "#9ca3af" }}>
                  Chưa có dữ liệu báo cáo cho tuần này.
                </td>
              </tr>
            )}
            {!loading && paginatedItems.map((r) => (
              <tr
                key={r.id}
                className={styles.dataRow}
                onClick={() => setSelectedReport(r)}
              >
                <td>{r.week}</td>
                <td className={styles.tdName}>{r.employeeName}</td>
                <td>{r.projectCount}</td>
                <td>{r.learningCount}</td>
                <td>{r.seminarCount}</td>
                <td>{r.otherCount}</td>
                <td className={styles.tdTotal}><strong>{r.totalWorklog}</strong></td>
                <td>{r.projectEffort}</td>
                <td>{r.learningEffort}</td>
                <td>{r.seminarEffort}</td>
                <td>{r.otherEffort}</td>
                <td className={styles.tdTotal}><strong>{r.totalEffort}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className={styles.mobileList}>
        {loading && (
          <div style={{ padding: 20, textAlign: "center", color: "#9ca3af" }}>Đang tải...</div>
        )}
        {!loading && paginatedItems.length === 0 && (
          <div style={{ padding: 40, textAlign: "center", color: "#9ca3af" }}>
            Chưa có báo cáo nào cho tuần này.
          </div>
        )}
        {!loading &&
          paginatedItems.map((r) => (
            <WeeklyReportMobileCard
              key={r.id}
              report={r}
              onClick={() => setSelectedReport(r)}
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
  );
};

export default ReportPage;
