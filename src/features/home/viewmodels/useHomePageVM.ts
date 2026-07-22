import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { ICurrentUser } from "@core/models";
import {
  WorklogRepository,
  WeeklyReportRepository,
  type IWorklog,
  WorklogService,
  getCurrentWeek,
  type IWeekInfo,
} from "@features/reports";
import { PlanRepository } from "@features/plans";
import DepartmentRepository, { TSSRole, type IDepartmentSPItem } from "@core/repositories/DepartmentRepository";
import { ProjectRepository, ProjectService } from "@features/projects";
import { CategoryRepository, type ICategory } from "@features/categories";
import { safeAction, createLogger } from "@core/helper";
import type { IWorklogScopeInfo } from "@features/reports/services/WorklogService";
import type { IProjectScopeInfo } from "@features/projects/services/ProjectService";

import type {
  IHomeCategoryBreakdown,
  IHomeWeekRange,
} from "../models/IHomeDashboard";
import {
  EMPTY_EFFORT_BREAKDOWN,
  EMPTY_MANAGER_SUMMARY,
  EMPTY_CATEGORY_BREAKDOWN,
  HOME_ROLE_META,
  EFFORT_LIMIT,
} from "../constants/homeDashboard.constants";
import { getMonthPeriodLabel, getMonthWeekRange, getPreviousPeriod } from "../utils/monthPeriod";
import { transformChartData } from "../utils/chartDataTransformer";
import { usePersonalDashboardVM } from "./usePersonalDashboardVM";
import { useTeamDashboardVM } from "./useTeamDashboardVM";
import { useOperationalAlertsVM } from "./useOperationalAlertsVM";

const logger = createLogger("HomePageVM");

export const useHomePageVM = (
  context: WebPartContext,
  currentUser: ICurrentUser
) => {
  const worklogRepoRef = React.useRef(new WorklogRepository(context));
  const planRepoRef = React.useRef(new PlanRepository(context));
  const reportRepoRef = React.useRef(new WeeklyReportRepository(context));
  const deptRepoRef = React.useRef(new DepartmentRepository(context));
  const projectRepoRef = React.useRef(new ProjectRepository(context));
  const categoryRepoRef = React.useRef(new CategoryRepository(context));

  const worklogServiceRef = React.useRef(
    new WorklogService(
      worklogRepoRef.current,
      planRepoRef.current,
      reportRepoRef.current,
      deptRepoRef.current
    )
  );
  const projectServiceRef = React.useRef(
    new ProjectService(projectRepoRef.current, deptRepoRef.current)
  );

  const currentUserEmail = currentUser?.email?.toLowerCase() || "";

  const staticLoadedRef = React.useRef(false);
  const scopeInfoRef = React.useRef<IWorklogScopeInfo | null>(null);
  const projectScopeRef = React.useRef<IProjectScopeInfo | null>(null);
  const lastLoadedEmailRef = React.useRef<string>("");
  const scopeMemberEmailsRef = React.useRef<string[]>([]);

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [categoryBreakdownError, setCategoryBreakdownError] = React.useState<string | null>(null);

  const [role, setRole] = React.useState<TSSRole>(TSSRole.Employee);
  const [categoryBreakdown, setCategoryBreakdown] = React.useState<IHomeCategoryBreakdown>(
    EMPTY_CATEGORY_BREAKDOWN
  );
  const [allEmployeeNames, setAllEmployeeNames] = React.useState<Record<string, string>>({});
  const [selectedProjectId, setSelectedProjectId] = React.useState<number | null>(null);

  const defaultPeriod = React.useMemo(() => {
    const now = new Date();
    return getMonthWeekRange(now.getFullYear(), now.getMonth() + 1);
  }, []);

  const [selectedPeriod, setSelectedPeriod] = React.useState<IHomeWeekRange>(defaultPeriod);
  const selectedPeriodLabel = getMonthPeriodLabel(selectedPeriod);

  const [customComparisonPeriod, setCustomComparisonPeriod] = React.useState<IHomeWeekRange | null>(null);

  const comparisonPeriod = React.useMemo(() => {
    if (customComparisonPeriod) return customComparisonPeriod;
    return getPreviousPeriod(selectedPeriod);
  }, [selectedPeriod, customComparisonPeriod]);

  const handleSetSelectedPeriod = React.useCallback((period: IHomeWeekRange) => {
    setSelectedPeriod(period);
    setCustomComparisonPeriod(null);
  }, []);

  // ── Instantiate specialized Sub-ViewModels ──
  const personalVM = usePersonalDashboardVM(
    worklogServiceRef.current,
    currentUserEmail,
    selectedPeriod
  );

  const teamVM = useTeamDashboardVM(
    worklogServiceRef.current,
    projectServiceRef.current,
    deptRepoRef.current,
    currentUserEmail,
    selectedPeriod,
    role
  );

  const alertsVM = useOperationalAlertsVM(
    worklogServiceRef.current,
    currentUserEmail,
    role,
    teamVM.scopeMemberEmails,
    teamVM.managerEmails,
    allEmployeeNames,
    teamVM.departments
  );

  // Destructure state and callbacks to ensure stable references in dependency arrays
  const {
    personalEffort,
    effortBreakdown,
    effortError,
    setPersonalEffort,
    setEffortBreakdown,
    loadPersonalData,
  } = personalVM;

  const {
    projectsError,
    managerError,
    trackedProjects,
    managerSummary,
    managerWorklogs,
    prevManagerWorklogs,
    comparisonLoading,
    departments,
    scopeMemberEmails,
    managerEmails,
    monthlyReport,
    setTrackedProjects,
    setManagerSummary,
    setManagerWorklogs,
    setPrevManagerWorklogs,
    setDepartments,
    setScopeMemberEmails,
    setManagerEmails,
    loadStaticConfig,
    loadProjects,
    loadTeamData,
    loadComparisonOnly,
  } = teamVM;

  const {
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
  } = alertsVM;

  // Maintain active request session count to avoid Race Conditions
  const currentRequestIdRef = React.useRef(0);

  const loadDashboard = React.useCallback(
    async (force = false) => {
      if (!currentUserEmail) return;

      const isUserChanged = lastLoadedEmailRef.current !== currentUserEmail;
      if (isUserChanged) {
        staticLoadedRef.current = false;
        lastLoadedEmailRef.current = currentUserEmail;
      }

      const isInitialOrForce = !staticLoadedRef.current || force;
      const requestId = ++currentRequestIdRef.current;

      setLoading(true);
      setError(null);
      setCategoryBreakdownError(null);

      if (isInitialOrForce) {
        DepartmentRepository.clearCache();
        CategoryRepository.clearCache();

        setRole(TSSRole.Employee);
        setPersonalEffort(0);
        setEffortBreakdown(EMPTY_EFFORT_BREAKDOWN);
        setCategoryBreakdown(EMPTY_CATEGORY_BREAKDOWN);
        setTrackedProjects([]);
        setManagerSummary(EMPTY_MANAGER_SUMMARY);
        setManagerWorklogs([]);
        setPrevManagerWorklogs([]);
        setDepartments([]);
        setScopeMemberEmails([]);
        setManagerEmails(new Set());
        setAllEmployeeNames({});
        setSelectedProjectId(null);
        setWeeklyReports([]);
        setCurrentWeekWorklogs([]);
        setCurrentWeekReports([]);
      } else {
        setPersonalEffort(0);
        setEffortBreakdown(EMPTY_EFFORT_BREAKDOWN);
        setCategoryBreakdown(EMPTY_CATEGORY_BREAKDOWN);
        setManagerSummary(EMPTY_MANAGER_SUMMARY);
        setManagerWorklogs([]);
        setPrevManagerWorklogs([]);
        setWeeklyReports([]);
      }

      try {
        let scopeInfo: IWorklogScopeInfo;
        let projectScopeInfo: IProjectScopeInfo | null = null;
        let categoriesData: ICategory[] = [];
        let departmentsData: IDepartmentSPItem[] = [];
        let employeeNamesData: Record<string, string> = {};

        if (isInitialOrForce) {
          const [
            worklogScopeResult,
            projectScopeResult,
            categoriesResult,
            departmentsResult,
            employeeNamesResult,
          ] = await Promise.all([
            worklogServiceRef.current.getScopeInfo(currentUserEmail),
            projectServiceRef.current.getScopeInfo(currentUserEmail),
            categoryRepoRef.current.getAll(),
            deptRepoRef.current.getAllDepartments(),
            deptRepoRef.current.getAllEmployeeNames(),
          ]);

          if (currentRequestIdRef.current !== requestId) return;

          scopeInfo = worklogScopeResult;
          scopeInfoRef.current = worklogScopeResult;

          projectScopeInfo = projectScopeResult;
          projectScopeRef.current = projectScopeResult;

          categoriesData = categoriesResult;
          departmentsData = departmentsResult;
          employeeNamesData = employeeNamesResult;

          setAllEmployeeNames(employeeNamesData);
          staticLoadedRef.current = true;

          // Initialize static configurations inside Team VM
          await loadStaticConfig(categoriesData, departmentsData);
        } else {
          scopeInfo = scopeInfoRef.current!;
          projectScopeInfo = projectScopeRef.current;
        }

        const nextRole = scopeInfo.role;
        setRole(nextRole);

        // Call load actions inside sub-VMs
        const personalPromise = loadPersonalData(requestId, currentRequestIdRef, scopeInfo);
        const weeklyPromise = loadWeeklyReports(
          requestId,
          currentRequestIdRef,
          selectedPeriod.startWeek,
          selectedPeriod.endWeek,
          selectedPeriod.year,
          scopeInfo,
          nextRole
        );

        const isManagerOrUnitManager = nextRole === TSSRole.Manager || nextRole === TSSRole.UnitManager;
        const teamPromise = isManagerOrUnitManager
          ? loadTeamData(requestId, currentRequestIdRef, isInitialOrForce, scopeMemberEmailsRef, scopeInfo, nextRole)
          : Promise.resolve({ managerWorklogs: [], prevManagerWorklogs: [] });

        const projectsPromise = isInitialOrForce
          ? loadProjects(requestId, currentRequestIdRef, projectScopeInfo, nextRole)
          : Promise.resolve();

        const [personalLogs, _, teamDataResult] = await Promise.all([
          personalPromise,
          weeklyPromise,
          teamPromise,
          projectsPromise,
        ]);

        if (currentRequestIdRef.current !== requestId) return;

        // Build chart category breakdown data
        let breakdownLogs: IWorklog[] = [];
        if (isManagerOrUnitManager) {
          breakdownLogs = teamDataResult.managerWorklogs;
        } else {
          breakdownLogs = personalLogs;
        }

        try {
          const allCats = await categoryRepoRef.current.getAll();
          if (currentRequestIdRef.current !== requestId) return;
          const chartData = transformChartData(breakdownLogs, allCats);
          setCategoryBreakdown(chartData);
        } catch (catErr: any) {
          setCategoryBreakdownError("Không thể tải cấu trúc sơ đồ phân loại.");
        }
      } catch (err: any) {
        logger.error("loadDashboard error:", err);
        setError(err?.message || "Có lỗi xảy ra khi tải dữ liệu trang chủ.");
      } finally {
        if (currentRequestIdRef.current === requestId) {
          setLoading(false);
        }
      }
    },
    [
      currentUserEmail,
      selectedPeriod,
      loadPersonalData,
      setPersonalEffort,
      setEffortBreakdown,
      loadStaticConfig,
      loadWeeklyReports,
      loadTeamData,
      loadProjects,
      setWeeklyReports,
      setCurrentWeekWorklogs,
      setCurrentWeekReports,
      setTrackedProjects,
      setManagerSummary,
      setManagerWorklogs,
      setPrevManagerWorklogs,
      setDepartments,
      setScopeMemberEmails,
      setManagerEmails,
    ]
  );

  const loadDashboardRef = React.useRef(loadDashboard);
  React.useEffect(() => {
    loadDashboardRef.current = loadDashboard;
  }, [loadDashboard]);

  React.useEffect(() => {
    void loadDashboardRef.current();
  }, [currentUserEmail, selectedPeriod]);

  // Load unreported week logs/reports when unreportedWeek changes
  React.useEffect(() => {
    loadUnreportedWeekData(unreportedWeek, role);
  }, [unreportedWeek, role, currentUserEmail, loadUnreportedWeekData]);

  // Load comparison logs when comparisonPeriod changes
  React.useEffect(() => {
    loadComparisonOnly(comparisonPeriod, role);
  }, [comparisonPeriod, role, loading, currentUserEmail, loadComparisonOnly]);

  const roleMeta = HOME_ROLE_META[role];

  const managerCardTitle = React.useMemo(() => {
    let suffix = "tháng này";
    if (selectedPeriod) {
      const { periodType } = selectedPeriod;
      if (periodType === "quarter") suffix = "quý này";
      else if (periodType === "year") suffix = "năm này";
      else if (periodType === "range") suffix = "trong kỳ";
    }
    return `Tổng quan`;
  }, [selectedPeriod]);

  return {
    spContext: context,
    loading,
    error,
    effortError,
    projectsError,
    managerError,
    role,
    homeVariant: roleMeta.homeVariant,
    projectCardTitle: roleMeta.projectCardTitle,
    managerCardTitle,
    personalEffort,
    effortBreakdown,
    categoryBreakdown,
    categoryBreakdownError,
    trackedProjects,
    managerSummary,
    monthlyReport,
    selectedProjectId,
    setSelectedProjectId,
    weeklyReports,
    weeklyReportsError,
    weeklyReportsScopeLabel,
    selectedPeriod,
    selectedPeriodLabel,
    setSelectedPeriod: handleSetSelectedPeriod,
    comparisonPeriod,
    setComparisonPeriod: setCustomComparisonPeriod,
    comparisonLoading,
    effortLimit: EFFORT_LIMIT * selectedPeriod.weeks.length,
    departments,
    allEmployeeNames,
    departmentCode: scopeInfoRef.current?.departmentCode || undefined,
    missingReporters,
    operationalNarratives,
    unreportedWeek,
    setUnreportedWeek,
    unreportedWeekLoading,
    unreportedWeekError,
    reload: React.useCallback(() => loadDashboard(true), [loadDashboard]),
  };
};

export type UseHomePageVMReturn = ReturnType<typeof useHomePageVM>;
