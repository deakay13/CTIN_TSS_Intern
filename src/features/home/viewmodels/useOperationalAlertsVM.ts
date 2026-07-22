import * as React from "react";
import type { WorklogService, IWorklog, IWeeklyReport, IWeekInfo } from "@features/reports";
import { getCurrentWeek } from "@features/reports";
import { TSSRole } from "@core/repositories/DepartmentRepository";
import { safeAction } from "@core/helper";

export interface IOperationalNarrativeItem {
  worklogId: number;
  employeeEmail: string;
  employeeName: string;
  text: string;
  projectTitle?: string;
}

export const useOperationalAlertsVM = (
  worklogService: WorklogService,
  email: string,
  role: TSSRole,
  scopeMemberEmails: string[],
  managerEmails: Set<string>,
  allEmployeeNames: Record<string, string>,
  departments: Array<{ code: string; title: string; memberEmails: string[] }>
) => {
  const [weeklyReports, setWeeklyReports] = React.useState<IWeeklyReport[]>([]);
  const [weeklyReportsError, setWeeklyReportsError] = React.useState<string | null>(null);
  const [weeklyReportsScopeLabel, setWeeklyReportsScopeLabel] = React.useState<string>("");

  const [currentWeekWorklogs, setCurrentWeekWorklogs] = React.useState<IWorklog[]>([]);
  const [currentWeekReports, setCurrentWeekReports] = React.useState<IWeeklyReport[]>([]);

  const [unreportedWeek, setUnreportedWeek] = React.useState<IWeekInfo>(getCurrentWeek());
  const [unreportedWeekLoading, setUnreportedWeekLoading] = React.useState(false);
  const [unreportedWeekError, setUnreportedWeekError] = React.useState<string | null>(null);

  const loadWeeklyReports = React.useCallback(
    async (
      requestId: number,
      currentRequestIdRef: React.RefObject<number>,
      startWeek: number,
      endWeek: number,
      year: number,
      scopeInfo: any,
      activeRole?: TSSRole
    ) => {
      if (!email || !scopeInfo) return;

      setWeeklyReportsError(null);
      const currentRole = activeRole || scopeInfo.role || role;
      let scopeLabel = "cá nhân";
      if (currentRole === TSSRole.UnitManager) scopeLabel = "Phòng ban";
      if (currentRole === TSSRole.Manager) scopeLabel = "Toàn trung tâm";
      setWeeklyReportsScopeLabel(scopeLabel);

      const weeklyResult = await safeAction(
        () => worklogService.getWeeklyReportsByRange(startWeek, endWeek, year, email, scopeInfo),
        "Tải dữ liệu báo cáo tuần"
      );

      if (currentRequestIdRef.current !== requestId) return;

      if (weeklyResult.success) {
        setWeeklyReports(weeklyResult.data || []);
      } else {
        setWeeklyReportsError(weeklyResult.error);
      }
    },
    [email, role, worklogService]
  );

  const loadUnreportedWeekData = React.useCallback(
    async (targetWeek: IWeekInfo, activeRole?: TSSRole) => {
      if (!email || !targetWeek) return;

      const currentRole = activeRole || role;
      const isManager = currentRole === TSSRole.Manager;
      const isUnitManager = currentRole === TSSRole.UnitManager;

      if (!isManager && !isUnitManager) return;

      setUnreportedWeekLoading(true);
      setUnreportedWeekError(null);

      const managerScope = isManager ? "center" : "department";

      try {
        const info = await worklogService.getScopeInfo(email);
        const [worklogsRes, reportsRes] = await Promise.all([
          safeAction(
            () =>
              worklogService.getWorklogsByWeekRange(targetWeek.week, targetWeek.week, targetWeek.year, email, {
                ...info,
                scope: managerScope,
              }),
            "Tải dữ liệu worklog tuần chưa báo cáo"
          ),
          safeAction(
            () =>
              worklogService.getWeeklyReportsByRange(targetWeek.week, targetWeek.week, targetWeek.year, email, info),
            "Tải dữ liệu báo cáo tuần chưa báo cáo"
          ),
        ]);

        if (worklogsRes.success && reportsRes.success) {
          setCurrentWeekWorklogs(worklogsRes.data || []);
          setCurrentWeekReports(reportsRes.data || []);
        } else {
          setUnreportedWeekError(worklogsRes.error || reportsRes.error || "Lỗi tải dữ liệu tuần");
        }
      } catch (err: any) {
        setUnreportedWeekError(err?.message || "Lỗi hệ thống khi tải dữ liệu tuần");
      } finally {
        setUnreportedWeekLoading(false);
      }
    },
    [email, role, worklogService]
  );

  const missingReporters = React.useMemo(() => {
    if (role !== TSSRole.Manager && role !== TSSRole.UnitManager) {
      return [];
    }

    const submittedEmails = new Set(
      currentWeekWorklogs.filter((log) => log.effort > 0).map((log) => log.employeeEmail.toLowerCase())
    );

    const unreportedEmails = scopeMemberEmails.filter(
      (email) => !submittedEmails.has(email) && !managerEmails.has(email.toLowerCase())
    );

    const groupedMap = new Map<string, { email: string; name: string }[]>();
    const otherGroup: { email: string; name: string }[] = [];

    unreportedEmails.forEach((email) => {
      const name = allEmployeeNames[email] || email.split("@")[0];
      const dept = departments.find((d) => d.memberEmails.map((e) => e.toLowerCase()).includes(email));

      if (dept) {
        if (!groupedMap.has(dept.title)) {
          groupedMap.set(dept.title, []);
        }
        groupedMap.get(dept.title)?.push({ email, name });
      } else {
        otherGroup.push({ email, name });
      }
    });

    const result: { departmentName: string; employees: { email: string; name: string }[] }[] = [];
    groupedMap.forEach((employees, departmentName) => {
      employees.sort((a, b) => a.name.localeCompare(b.name));
      result.push({ departmentName, employees });
    });

    result.sort((a, b) => a.departmentName.localeCompare(b.departmentName));

    return result;
  }, [role, currentWeekWorklogs, scopeMemberEmails, managerEmails, allEmployeeNames, departments]);

  const operationalNarratives = React.useMemo(() => {
    const risks: IOperationalNarrativeItem[] = [];
    const nextPlans: IOperationalNarrativeItem[] = [];
    const recommendations: IOperationalNarrativeItem[] = [];

    currentWeekWorklogs.forEach((log) => {
      if (log.risk && log.risk.trim()) {
        risks.push({
          worklogId: log.id,
          employeeEmail: log.employeeEmail,
          employeeName: log.employeeName,
          text: log.risk.trim(),
          projectTitle: log.projectTitle,
        });
      }
      if (log.nextPlan && log.nextPlan.trim()) {
        nextPlans.push({
          worklogId: log.id,
          employeeEmail: log.employeeEmail,
          employeeName: log.employeeName,
          text: log.nextPlan.trim(),
          projectTitle: log.projectTitle,
        });
      }
      if (log.recommendation && log.recommendation.trim()) {
        recommendations.push({
          worklogId: log.id,
          employeeEmail: log.employeeEmail,
          employeeName: log.employeeName,
          text: log.recommendation.trim(),
          projectTitle: log.projectTitle,
        });
      }
    });

    return { risks, nextPlans, recommendations };
  }, [currentWeekWorklogs]);

  return {
    weeklyReports,
    weeklyReportsError,
    weeklyReportsScopeLabel,
    currentWeekWorklogs,
    currentWeekReports,
    unreportedWeek,
    unreportedWeekLoading,
    unreportedWeekError,
    missingReporters,
    operationalNarratives,
    setUnreportedWeek,
    setWeeklyReports,
    setCurrentWeekWorklogs,
    setCurrentWeekReports,
    loadWeeklyReports,
    loadUnreportedWeekData,
  };
};

export default useOperationalAlertsVM;
