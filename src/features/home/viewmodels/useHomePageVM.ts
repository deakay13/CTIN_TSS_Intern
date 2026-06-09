import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { ICurrentUser } from "@core/models";
import { WorklogRepository, WeeklyReportRepository, type IWeeklyReport, type IWorklog, WorklogService, getCurrentWeek, type IWeekInfo } from "@features/reports";
import { PlanRepository } from "@features/plans";
import DepartmentRepository, { SRMRole, type IDepartmentSPItem } from "@core/repositories/DepartmentRepository";
import { ProjectRepository, ProjectService, type IProject } from "@features/projects";
import { CategoryRepository, type ICategory } from "@features/categories";
import { safeAction, createLogger } from "@core/helper";
import type { IWorklogScopeInfo } from "@features/reports/services/WorklogService";
import type { IProjectScopeInfo } from "@features/projects/services/ProjectService";

import type {
  IHomeEffortBreakdown,
  IHomeManagerSummary,
  IHomeCategoryBreakdown,
  IHomeCategoryBreakdownItem,
  HomeBreakdownActivityType,
  IHomeWeekRange,
} from "../models/IHomeDashboard";
import {
  EMPTY_EFFORT_BREAKDOWN,
  EMPTY_MANAGER_SUMMARY,
  EMPTY_CATEGORY_BREAKDOWN,
  EMPTY_MONTHLY_REPORT,
  HOME_ROLE_META,
  EFFORT_LIMIT,
} from "../constants/homeDashboard.constants";
import { buildMonthlyReport, WORK_PACKAGE_DEFINITIONS, type IMonthlyReportCategoryConfig } from "../utils/monthlyReportDashboard";
import { getMonthPeriodLabel, getMonthWeekRange, getPreviousPeriod } from "../utils/monthPeriod";

const logger = createLogger("HomePageVM");

const BREAKDOWN_ACTIVITY_TYPES: HomeBreakdownActivityType[] = [
  "Project",
  "Seminar",
  "Learning",
  "Other",
];

function normalizeForSearch(value?: string | null): string {
  const text = (value || "").toLowerCase();
  const normalized =
    typeof text.normalize === "function"
      ? text.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      : text;

  return normalized.replace(/đ/g, "d").replace(/\s+/g, " ").trim();
}

function extractEmails(field: any): string[] {
  if (!field) return [];
  if (Array.isArray(field.results)) {
    return field.results.map((u: any) => u.EMail?.trim().toLowerCase()).filter(Boolean);
  }
  if (Array.isArray(field)) {
    return field.map((u: any) => u.EMail?.trim().toLowerCase()).filter(Boolean);
  }
  if (field.EMail) return [field.EMail.trim().toLowerCase()];
  return [];
}

function isCategoryGroup(category: ICategory, groupKey: "milestone" | "status" | "scope"): boolean {
  const group = normalizeForSearch(category.group);
  if (groupKey === "milestone") return group.includes("giai doan") || group.includes("cot moc");
  if (groupKey === "status") return group.includes("ket qua") || group === "trang thai";
  return group.includes("pham vi") && group.includes("cong viec");
}

function getScopePackageKey(title: string): typeof WORK_PACKAGE_DEFINITIONS[number]["key"] | null {
  const raw = (title || "").trim().toUpperCase();
  const exact = WORK_PACKAGE_DEFINITIONS.find(
    (definition) => raw === definition.key || raw.startsWith(`${definition.key} -`),
  );
  if (exact) return exact.key;

  const text = normalizeForSearch(title);
  return WORK_PACKAGE_DEFINITIONS.find((definition) => {
    const label = normalizeForSearch(definition.label);
    return label && (text.includes(label) || label.includes(text));
  })?.key || null;
}

function buildMonthlyCategoryConfig(categories: ICategory[]): IMonthlyReportCategoryConfig {
  const milestoneLabels = categories
    .filter((category) => isCategoryGroup(category, "milestone"))
    .map((category) => category.title)
    .filter(Boolean);
  const statusLabels = categories
    .filter((category) => isCategoryGroup(category, "status"))
    .map((category) => category.title)
    .filter(Boolean);
  const workPackageDefinitions = categories
    .filter((category) => isCategoryGroup(category, "scope"))
    .map((category) => {
      const key = getScopePackageKey(category.title);
      return key ? { key, label: category.title } : null;
    })
    .filter((definition): definition is NonNullable<typeof definition> => !!definition);

  return {
    milestoneLabels: Array.from(new Set(milestoneLabels)),
    statusLabels: Array.from(new Set(statusLabels)),
    workPackageDefinitions: Array.from(
      new Map(workPackageDefinitions.map((definition) => [definition.key, definition])).values(),
    ),
  };
}

const sortProjectsForRole = (
  projects: IProject[],
  role: SRMRole,
  email: string,
): IProject[] => {
  if (role !== SRMRole.Employee) {
    return [...projects].sort((a, b) => (b.id || 0) - (a.id || 0));
  }

  return [...projects].sort((a, b) => {
    const aEmails = new Set([
      ...(a.leaderEmail ? [a.leaderEmail.toLowerCase()] : []),
      ...(a.memberEmails?.map((e) => e.toLowerCase()) ?? []),
    ]);
    const bEmails = new Set([
      ...(b.leaderEmail ? [b.leaderEmail.toLowerCase()] : []),
      ...(b.memberEmails?.map((e) => e.toLowerCase()) ?? []),
    ]);
    const aPriority = aEmails.has(email) ? 1 : 0;
    const bPriority = bEmails.has(email) ? 1 : 0;

    if (aPriority !== bPriority) return bPriority - aPriority;
    return (b.id || 0) - (a.id || 0);
  });
};

export const useHomePageVM = (
  context: WebPartContext,
  currentUser: ICurrentUser,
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
      deptRepoRef.current,
    ),
  );
  const projectServiceRef = React.useRef(
    new ProjectService(projectRepoRef.current, deptRepoRef.current),
  );

  const staticLoadedRef = React.useRef(false);
  const scopeInfoRef = React.useRef<IWorklogScopeInfo | null>(null);
  const projectScopeRef = React.useRef<IProjectScopeInfo | null>(null);
  const lastLoadedComparisonPeriodRef = React.useRef<string>("");
  const lastLoadedEmailRef = React.useRef<string>("");
  const scopeMemberEmailsRef = React.useRef<string[]>([]);

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [effortError, setEffortError] = React.useState<string | null>(null);
  const [projectsError, setProjectsError] = React.useState<string | null>(null);
  const [managerError, setManagerError] = React.useState<string | null>(null);
  const [categoryBreakdownError, setCategoryBreakdownError] = React.useState<string | null>(null);

  const [role, setRole] = React.useState<SRMRole>(SRMRole.Employee);
  const [personalEffort, setPersonalEffort] = React.useState(0);
  const [effortBreakdown, setEffortBreakdown] = React.useState<IHomeEffortBreakdown>(
    EMPTY_EFFORT_BREAKDOWN,
  );
  const [categoryBreakdown, setCategoryBreakdown] = React.useState<IHomeCategoryBreakdown>(
    EMPTY_CATEGORY_BREAKDOWN,
  );
  const [trackedProjects, setTrackedProjects] = React.useState<IProject[]>([]);
  const [managerSummary, setManagerSummary] = React.useState<IHomeManagerSummary>(
    EMPTY_MANAGER_SUMMARY,
  );
  const [managerWorklogs, setManagerWorklogs] = React.useState<IWorklog[]>([]);
  const [prevManagerWorklogs, setPrevManagerWorklogs] = React.useState<IWorklog[]>([]);
  const [comparisonLoading, setComparisonLoading] = React.useState(false);
  const [monthlyCategoryConfig, setMonthlyCategoryConfig] = React.useState<IMonthlyReportCategoryConfig | undefined>(undefined);
  const [departments, setDepartments] = React.useState<{ code: string; title: string; memberEmails: string[] }[]>([]);
  const [scopeMemberEmails, setScopeMemberEmails] = React.useState<string[]>([]);
  const [allEmployeeNames, setAllEmployeeNames] = React.useState<Record<string, string>>({});
  const [selectedProjectId, setSelectedProjectId] = React.useState<number | null>(null);
  const [managerEmails, setManagerEmails] = React.useState<Set<string>>(new Set());

  const [weeklyReports, setWeeklyReports] = React.useState<IWeeklyReport[]>([]);
  const [weeklyReportsError, setWeeklyReportsError] = React.useState<string | null>(null);
  const [weeklyReportsScopeLabel, setWeeklyReportsScopeLabel] = React.useState<string>("");

  const [currentWeekWorklogs, setCurrentWeekWorklogs] = React.useState<IWorklog[]>([]);
  const [currentWeekReports, setCurrentWeekReports] = React.useState<IWeeklyReport[]>([]);

  const [unreportedWeek, setUnreportedWeek] = React.useState<IWeekInfo>(getCurrentWeek());
  const [unreportedWeekLoading, setUnreportedWeekLoading] = React.useState(false);
  const [unreportedWeekError, setUnreportedWeekError] = React.useState<string | null>(null);

  const defaultPeriod: IHomeWeekRange = React.useMemo(() => {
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

  const monthlyReport = React.useMemo(() => {
    if (loading || !selectedPeriod) return EMPTY_MONTHLY_REPORT;
    const isManager = role === SRMRole.Manager;
    const isUnitManager = role === SRMRole.UnitManager;
    if (!isManager && !isUnitManager) return EMPTY_MONTHLY_REPORT;

    let scopeLabel = "cá nhân";
    if (role === SRMRole.UnitManager) scopeLabel = "Phòng ban";
    if (role === SRMRole.Manager) scopeLabel = "Toàn trung tâm";

    return buildMonthlyReport({
      projects: trackedProjects,
      worklogs: managerWorklogs,
      selectedPeriod,
      scopeLabel,
      categoryConfig: monthlyCategoryConfig,
      prevWorklogs: prevManagerWorklogs,
      prevPeriod: comparisonPeriod || undefined,
    });
  }, [loading, selectedPeriod, trackedProjects, managerWorklogs, monthlyCategoryConfig, prevManagerWorklogs, comparisonPeriod, role]);

  const loadDashboard = React.useCallback(async (force = false) => {
    if (!currentUser?.email) return;

    const email = currentUser.email.toLowerCase();
    const isUserChanged = lastLoadedEmailRef.current !== email;
    if (isUserChanged) {
      staticLoadedRef.current = false;
      lastLoadedEmailRef.current = email;
    }

    const isInitialOrForce = !staticLoadedRef.current || force;

    setLoading(true);

    if (isInitialOrForce) {
      DepartmentRepository.clearCache();
      CategoryRepository.clearCache();

      setError(null);
      setEffortError(null);
      setProjectsError(null);
      setManagerError(null);
      setCategoryBreakdownError(null);
      setRole(SRMRole.Employee);
      setPersonalEffort(0);
      setEffortBreakdown(EMPTY_EFFORT_BREAKDOWN);
      setCategoryBreakdown(EMPTY_CATEGORY_BREAKDOWN);
      setTrackedProjects([]);
      setManagerSummary(EMPTY_MANAGER_SUMMARY);
      setManagerWorklogs([]);
      setPrevManagerWorklogs([]);
      setMonthlyCategoryConfig(undefined);
      setDepartments([]);
      setScopeMemberEmails([]);
      scopeMemberEmailsRef.current = [];
      setManagerEmails(new Set());
      setAllEmployeeNames({});
      setSelectedProjectId(null);
      setWeeklyReports([]);
      setWeeklyReportsError(null);
      setCurrentWeekWorklogs([]);
      setCurrentWeekReports([]);
      lastLoadedComparisonPeriodRef.current = "";
    } else {
      setError(null);
      setEffortError(null);
      setManagerError(null);
      setCategoryBreakdownError(null);
      setPersonalEffort(0);
      setEffortBreakdown(EMPTY_EFFORT_BREAKDOWN);
      setCategoryBreakdown(EMPTY_CATEGORY_BREAKDOWN);
      setManagerSummary(EMPTY_MANAGER_SUMMARY);
      setManagerWorklogs([]);
      setPrevManagerWorklogs([]);
      setWeeklyReports([]);
      setWeeklyReportsError(null);
    }

    const { startWeek, endWeek, year } = selectedPeriod;
    const prevPeriod = getPreviousPeriod(selectedPeriod);

    try {
      let scopeInfo: IWorklogScopeInfo;
      let projectScopeInfo: IProjectScopeInfo | undefined;
      let categoriesData: ICategory[] | undefined;
      let departmentsData: IDepartmentSPItem[] | undefined;
      let employeeNamesData: Record<string, string> | undefined;

      if (isInitialOrForce) {
        const [
          worklogScopeResult,
          projectScopeResult,
          categoriesResult,
          departmentsResult,
          employeeNamesResult,
        ] = await Promise.all([
          worklogServiceRef.current.getScopeInfo(email),
          projectServiceRef.current.getScopeInfo(email),
          categoryRepoRef.current.getAll(),
          deptRepoRef.current.getAllDepartments(),
          deptRepoRef.current.getAllEmployeeNames(),
        ]);

        scopeInfo = worklogScopeResult;
        scopeInfoRef.current = worklogScopeResult;

        projectScopeInfo = projectScopeResult;
        projectScopeRef.current = projectScopeResult;

        categoriesData = categoriesResult;
        departmentsData = departmentsResult;
        employeeNamesData = employeeNamesResult;

        const categoryConfig = buildMonthlyCategoryConfig(categoriesData);
        setMonthlyCategoryConfig(categoryConfig);

        const centerDept = departmentsData.find((d) => d.Code?.toUpperCase() === "TVGP");
        if (centerDept) {
          const childDepts = departmentsData.filter((d) => d.ParentDepartment?.Id === centerDept.Id);
          const allManagerEmails = new Set<string>();

          const mappedDepts = childDepts.map((d) => {
            const emails = new Set<string>();
            const addEmails = (field: any, isManager = false) => {
              extractEmails(field).forEach((e) => {
                emails.add(e);
                if (isManager) allManagerEmails.add(e.toLowerCase());
              });
            };
            addEmails(d.Manager, true);
            addEmails(d.DeputyManager, true);
            addEmails(d.Members);
            addEmails(d.Collaborators);
            return {
              code: d.Code || "",
              title: d.Title || "",
              memberEmails: Array.from(emails),
            };
          });

          extractEmails(centerDept.Manager).forEach((e) => allManagerEmails.add(e.toLowerCase()));

          setDepartments(mappedDepts);
          setManagerEmails(allManagerEmails);
        }

        setAllEmployeeNames(employeeNamesData);
      } else {
        scopeInfo = scopeInfoRef.current!;
        projectScopeInfo = projectScopeRef.current || undefined;
      }

      const nextRole = scopeInfo.role;
      const isManager = nextRole === SRMRole.Manager;
      const isUnitManager = nextRole === SRMRole.UnitManager;

      setRole(nextRole);

      let scopeLabel = "cá nhân";
      if (nextRole === SRMRole.UnitManager) scopeLabel = "Phòng ban";
      if (nextRole === SRMRole.Manager) scopeLabel = "Toàn trung tâm";
      setWeeklyReportsScopeLabel(scopeLabel);

      const promises: Promise<any>[] = [
        safeAction(
          () =>
            worklogServiceRef.current.getWorklogsByWeekRange(startWeek, endWeek, year, email, {
              ...scopeInfo,
              scope: "own",
            }),
          "Tải dữ liệu personal worklog",
        ),
        safeAction(
          () =>
            worklogServiceRef.current.getWeeklyReportsByRange(
              startWeek, endWeek, year,
              email,
              scopeInfo
            ),
          "Tải dữ liệu báo cáo tuần"
        ),
      ];

      let projectsResultIndex: number | null = null;
      let scopeMembersResultIndex: number | null = null;
      if (isInitialOrForce) {
        projectsResultIndex = promises.length;
        promises.push(
          safeAction(
            () =>
              projectServiceRef.current.getProjectsByScope(
                email,
                projectScopeInfo,
              ),
            "Tải danh sách dự án",
          )
        );

        if (isManager || isUnitManager) {
          scopeMembersResultIndex = promises.length;
          promises.push(
            safeAction(
              async () => {
                if (isManager) {
                  return deptRepoRef.current.getCenterEmails();
                }
                if (!scopeInfo.departmentCode) {
                  return [];
                }
                return deptRepoRef.current.getEmailsByDeptCode(scopeInfo.departmentCode);
              },
              "Tải danh sách nhân sự phạm vi quản lý",
            )
          );
        }
      }

      let teamResultIndex: number | null = null;
      let prevTeamResultIndex: number | null = null;

      if (isManager || isUnitManager) {
        const managerScope = isManager ? "center" : "department";

        teamResultIndex = promises.length;
        promises.push(
          safeAction(
            () =>
              worklogServiceRef.current.getWorklogsByWeekRange(startWeek, endWeek, year, email, {
                ...scopeInfo,
                scope: managerScope,
              }),
            "Tải dữ liệu team summary",
          )
        );

        prevTeamResultIndex = promises.length;
        promises.push(
          safeAction(
            () =>
              worklogServiceRef.current.getWorklogsByWeekRange(
                prevPeriod.startWeek,
                prevPeriod.endWeek,
                prevPeriod.year,
                email,
                {
                  ...scopeInfo,
                  scope: managerScope,
                }
              ),
            "Tải dữ liệu team summary kỳ trước",
          )
        );
      }

      const results = await Promise.allSettled(promises);
      let managerWorklogsData: IWorklog[] = [];
      let prevManagerWorklogsData: IWorklog[] = [];

      const ownWorklogResult = results[0];
      if (ownWorklogResult.status === "fulfilled") {
        if (ownWorklogResult.value.success) {
          const logs = ownWorklogResult.value.data;
          let total = 0;
          const breakdown: IHomeEffortBreakdown = {
            Project: 0,
            Learning: 0,
            Seminar: 0,
            Other: 0,
            Total: 0,
          };

          logs.forEach((worklog: any) => {
            total += worklog.effort;
            if (
              worklog.activityType &&
              breakdown[worklog.activityType as keyof IHomeEffortBreakdown] !== undefined
            ) {
              breakdown[worklog.activityType as keyof IHomeEffortBreakdown] += worklog.effort;
            } else {
              breakdown.Other += worklog.effort;
            }
          });

          breakdown.Total = total;
          setPersonalEffort(total);
          setEffortBreakdown(breakdown);
        } else {
          setEffortError(ownWorklogResult.value.error);
        }
      } else {
        setEffortError(ownWorklogResult.reason?.message || "Lỗi hệ thống khi tải effort");
      }

      const weeklyResult = results[1];
      if (weeklyResult.status === "fulfilled") {
        if (weeklyResult.value.success) {
          setWeeklyReports(weeklyResult.value.data);
        } else {
          setWeeklyReportsError(weeklyResult.value.error);
        }
      } else {
        setWeeklyReportsError(weeklyResult.reason?.message || "Lỗi hệ thống khi tải báo cáo tuần");
      }

      if (isInitialOrForce && projectsResultIndex !== null) {
        const projectsResult = results[projectsResultIndex];
        if (projectsResult.status === "fulfilled") {
          if (projectsResult.value.success) {
            const allProjects = projectsResult.value.data;
            const sortedProjects = sortProjectsForRole(allProjects, nextRole, email);
            setTrackedProjects(sortedProjects);
          } else {
            setProjectsError(projectsResult.value.error);
          }
        } else {
          setProjectsError(projectsResult.reason?.message || "Lỗi hệ thống khi tải projects");
        }
      }

      if (isManager || isUnitManager) {
        let totalHeadcount = 0;
        let memberEmails: string[] = [];

        if (isInitialOrForce && scopeMembersResultIndex !== null) {
          const scopeMembersResult = results[scopeMembersResultIndex];
          if (
            scopeMembersResult &&
            scopeMembersResult.status === "fulfilled" &&
            scopeMembersResult.value.success
          ) {
            memberEmails = (scopeMembersResult.value.data as string[]).map((memberEmail) =>
              memberEmail.toLowerCase()
            );
            totalHeadcount = new Set(memberEmails).size;
          }
          scopeMemberEmailsRef.current = memberEmails;
          setScopeMemberEmails(memberEmails);
        } else {
          memberEmails = scopeMemberEmailsRef.current;
          totalHeadcount = new Set(memberEmails).size;
        }

        if (teamResultIndex !== null) {
          const teamResult = results[teamResultIndex];
          if (teamResult.status === "fulfilled") {
            if (teamResult.value.success) {
              const teamLogs = teamResult.value.data;
              managerWorklogsData = teamLogs;
              let teamTotalEffort = 0;
              const userSet = new Set<string>();

              teamLogs.forEach((worklog: any) => {
                if (worklog.effort > 0) {
                  teamTotalEffort += worklog.effort;
                  userSet.add(worklog.employeeEmail.toLowerCase());
                }
              });

              setManagerSummary({
                headcount: userSet.size,
                totalEffort: teamTotalEffort,
                totalHeadcount: totalHeadcount || userSet.size,
              });
            } else {
              setManagerError(teamResult.value.error);
            }
          } else {
            setManagerError(teamResult.reason?.message || "Lỗi hệ thống khi tải tổng quan");
          }
        }

        if (prevTeamResultIndex !== null) {
          const prevTeamResult = results[prevTeamResultIndex];
          if (prevTeamResult && prevTeamResult.status === "fulfilled" && prevTeamResult.value.success) {
            prevManagerWorklogsData = prevTeamResult.value.data || [];
            const compPeriodKey = `${prevPeriod.startWeek}-${prevPeriod.endWeek}-${prevPeriod.year}`;
            lastLoadedComparisonPeriodRef.current = compPeriodKey;
          }
        }

        setManagerWorklogs(managerWorklogsData);
        setPrevManagerWorklogs(prevManagerWorklogsData);

      }

      let breakdownLogs: IWorklog[] = [];
      if (isManager || isUnitManager) {
        breakdownLogs = managerWorklogsData;
      } else {
        if (ownWorklogResult.status === "fulfilled" && ownWorklogResult.value.success) {
          breakdownLogs = ownWorklogResult.value.data;
        } else {
          setCategoryBreakdownError("Không thể tải dữ liệu personal để xây dựng phân nhóm");
        }
      }

      const categoryMap = new Map<number, string>();
      const allCategories = await categoryRepoRef.current.getAll();
      allCategories.forEach((cat) => {
        if (cat.id && cat.title) {
          categoryMap.set(cat.id, cat.title);
        }
      });

      const statusMaps = new Map<
        HomeBreakdownActivityType,
        Map<string | number, IHomeCategoryBreakdownItem>
      >();
      const phaseMaps = new Map<
        HomeBreakdownActivityType,
        Map<string | number, IHomeCategoryBreakdownItem>
      >();
      const techRadarMap = new Map<
        string | number,
        { label: string; counts: Record<HomeBreakdownActivityType, number> }
      >();

      allCategories.forEach((cat) => {
        const isPhase = isCategoryGroup(cat, "milestone");
        const isStatus = isCategoryGroup(cat, "status");
        const isScope = isCategoryGroup(cat, "scope");

        if (!isPhase && !isStatus && !isScope && cat.id && cat.title) {
          techRadarMap.set(cat.id, {
            label: cat.title,
            counts: { Project: 0, Seminar: 0, Learning: 0, Other: 0 },
          });
        }
      });
      techRadarMap.set("unassigned", {
        label: "Chưa gán",
        counts: { Project: 0, Seminar: 0, Learning: 0, Other: 0 },
      });

      BREAKDOWN_ACTIVITY_TYPES.forEach((activityType) => {
        const pMap = new Map<string | number, IHomeCategoryBreakdownItem>();
        const sMap = new Map<string | number, IHomeCategoryBreakdownItem>();

        allCategories.forEach((cat) => {
          if (cat.id && cat.title) {
            if (isCategoryGroup(cat, "milestone")) {
              pMap.set(cat.id, { id: cat.id, title: cat.title, effort: 0, worklogCount: 0 });
            } else if (isCategoryGroup(cat, "status")) {
              sMap.set(cat.id, { id: cat.id, title: cat.title, effort: 0, worklogCount: 0 });
            }
          }
        });

        pMap.set("unassigned", { id: "unassigned", title: "Chưa gán", effort: 0, worklogCount: 0 });
        sMap.set("unassigned", { id: "unassigned", title: "Chưa gán", effort: 0, worklogCount: 0 });

        phaseMaps.set(activityType, pMap);
        statusMaps.set(activityType, sMap);
      });

      const normalizeBreakdownActivityType = (
        activityType: IWorklog["activityType"],
      ): HomeBreakdownActivityType => {
        if (BREAKDOWN_ACTIVITY_TYPES.includes(activityType as HomeBreakdownActivityType)) {
          return activityType as HomeBreakdownActivityType;
        }
        return "Other";
      };

      const addItem = (
        map: Map<string | number, IHomeCategoryBreakdownItem>,
        id: number | null | undefined,
        title: string | null | undefined,
        options?: {
          effort?: number;
          worklogCount?: number;
        },
      ) => {
        const key = id ? id : "unassigned";
        const effort = options?.effort ?? 0;
        const worklogCount = options?.worklogCount ?? 1;
        const label = id ? (title || "Không rõ") : "Chưa gán";

        const existing = map.get(key);
        if (existing) {
          existing.effort += effort;
          existing.worklogCount += worklogCount;
        } else {
          map.set(key, { id: key, title: label, effort, worklogCount });
        }
      };

      breakdownLogs.forEach((worklog) => {
        const activityType = normalizeBreakdownActivityType(worklog.activityType);

        let techs: { id: string | number; label: string }[] = [];
        if (worklog.categoryIds && worklog.categoryIds.length > 0) {
          const titles = worklog.categoryTitle ? worklog.categoryTitle.split(", ") : [];
          techs = worklog.categoryIds.map((id, idx) => {
            let label = categoryMap.get(id);
            if (!label && titles[idx]) {
              label = titles[idx];
            }
            return { id, label: label || `Công nghệ ${id}` };
          });
        } else {
          techs = [{ id: "unassigned", label: "Chưa gán" }];
        }

        techs.forEach((tech) => {
          let techEntry = techRadarMap.get(tech.id);
          if (!techEntry) {
            techEntry = {
              label: tech.label,
              counts: { Project: 0, Seminar: 0, Learning: 0, Other: 0 },
            };
            techRadarMap.set(tech.id, techEntry);
          }
          techEntry.counts[activityType] += 1;
        });

        const phaseMap = phaseMaps.get(activityType);
        if (phaseMap) {
          addItem(phaseMap, worklog.phaseId, worklog.phaseTitle, { worklogCount: 1 });
        }

        const statusMap = statusMaps.get(activityType);
        if (statusMap && worklog.effort > 0) {
          addItem(statusMap, worklog.statusId, worklog.statusTitle, {
            effort: worklog.effort,
            worklogCount: 1,
          });
        }
      });

      const metrics = Array.from(techRadarMap.values()).map((entry) => entry.label);

      const activityLabels: Record<HomeBreakdownActivityType, string> = {
        "Project": "Dự án",
        "Seminar": "Hội thảo",
        "Learning": "Học tập",
        "Other": "Khác",
      };

      const series = BREAKDOWN_ACTIVITY_TYPES.map((name) => ({
        name: activityLabels[name],
        data: Array.from(techRadarMap.values()).map((entry) => entry.counts[name]),
      }));
      const phase = BREAKDOWN_ACTIVITY_TYPES.map((activityType) => {
        const items = Array.from(phaseMaps.get(activityType)?.values() ?? []);
        items.sort((a, b) => b.worklogCount - a.worklogCount || a.title.localeCompare(b.title));

        return {
          key: activityType,
          label: activityLabels[activityType],
          totalCount: items.reduce((sum, item) => sum + item.worklogCount, 0),
          items,
        };
      });

      const status = BREAKDOWN_ACTIVITY_TYPES.map((activityType) => {
        const items = Array.from(statusMaps.get(activityType)?.values() ?? []);
        items.sort((a, b) => b.effort - a.effort || a.title.localeCompare(b.title));

        return {
          key: activityType,
          label: activityLabels[activityType],
          totalCount: items.reduce((sum, item) => sum + item.worklogCount, 0),
          items,
        };
      });

      setCategoryBreakdown({
        technology: { metrics, series },
        phase,
        status,
      });

      if (isInitialOrForce) {
        staticLoadedRef.current = true;
      }
    } catch (err: any) {
      logger.error("loadDashboard error:", err);
      setError(err?.message || "Có lỗi xảy ra khi tải dữ liệu trang chủ.");
    } finally {
      setLoading(false);
    }
  }, [currentUser, selectedPeriod]);

  React.useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  React.useEffect(() => {
    if (!currentUser?.email || !unreportedWeek) return;

    const email = currentUser.email.toLowerCase();
    const isManager = role === SRMRole.Manager;
    const isUnitManager = role === SRMRole.UnitManager;

    if (!isManager && !isUnitManager) return;

    let active = true;
    setUnreportedWeekLoading(true);
    setUnreportedWeekError(null);

    const managerScope = isManager ? "center" : "department";

    worklogServiceRef.current.getScopeInfo(email)
      .then(async (scopeInfo) => {
        if (!active) return null;
        return Promise.all([
          safeAction(
            () =>
              worklogServiceRef.current.getWorklogsByWeekRange(
                unreportedWeek.week,
                unreportedWeek.week,
                unreportedWeek.year,
                email,
                {
                  ...scopeInfo,
                  scope: managerScope,
                }
              ),
            "Tải dữ liệu worklog tuần chưa báo cáo"
          ),
          safeAction(
            () =>
              worklogServiceRef.current.getWeeklyReportsByRange(
                unreportedWeek.week,
                unreportedWeek.week,
                unreportedWeek.year,
                email,
                scopeInfo
              ),
            "Tải dữ liệu báo cáo tuần chưa báo cáo"
          )
        ]);
      })
      .then((results) => {
        if (!active || !results) return;
        const [worklogsRes, reportsRes] = results;
        if (worklogsRes.success && reportsRes.success) {
          setCurrentWeekWorklogs(worklogsRes.data || []);
          setCurrentWeekReports(reportsRes.data || []);
        } else {
          setUnreportedWeekError(worklogsRes.error || reportsRes.error || "Lỗi tải dữ liệu tuần");
        }
      })
      .catch((err) => {
        logger.error("Error loading unreported week worklogs/reports:", err);
        if (active) {
          setUnreportedWeekError(err?.message || "Lỗi hệ thống khi tải dữ liệu tuần");
        }
      })
      .finally(() => {
        if (active) {
          setUnreportedWeekLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [currentUser, unreportedWeek, role]);

  React.useEffect(() => {
    if (loading || !currentUser?.email || !comparisonPeriod) return;

    const email = currentUser.email.toLowerCase();
    const isManager = role === SRMRole.Manager;
    const isUnitManager = role === SRMRole.UnitManager;

    if (!isManager && !isUnitManager) return;

    const compPeriodKey = `${comparisonPeriod.startWeek}-${comparisonPeriod.endWeek}-${comparisonPeriod.year}`;
    if (lastLoadedComparisonPeriodRef.current === compPeriodKey) {
      return;
    }

    const managerScope = isManager ? "center" : "department";
    let active = true;

    setComparisonLoading(true);

    worklogServiceRef.current.getScopeInfo(email)
      .then((scopeInfo) => {
        if (!active) return null;
        return worklogServiceRef.current.getWorklogsByWeekRange(
          comparisonPeriod.startWeek,
          comparisonPeriod.endWeek,
          comparisonPeriod.year,
          email,
          {
            ...scopeInfo,
            scope: managerScope,
          }
        );
      })
      .then((result) => {
        if (!active) return;
        if (result) {
          setPrevManagerWorklogs(result);
          lastLoadedComparisonPeriodRef.current = compPeriodKey;
        }
      })
      .catch((err) => {
        logger.error("Error loading comparison worklogs:", err);
      })
      .finally(() => {
        if (active) {
          setComparisonLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [currentUser, comparisonPeriod, role, loading]);

  const missingReporters = React.useMemo(() => {
    if (loading || (role !== SRMRole.Manager && role !== SRMRole.UnitManager)) {
      return [];
    }

    const submittedEmails = new Set(
      currentWeekWorklogs
        .filter((log) => log.effort > 0)
        .map((log) => log.employeeEmail.toLowerCase())
    );

    const unreportedEmails = scopeMemberEmails.filter(
      (email) => !submittedEmails.has(email) && !managerEmails.has(email.toLowerCase())
    );

    const groupedMap = new Map<string, { email: string; name: string }[]>();
    const otherGroup: { email: string; name: string }[] = [];

    unreportedEmails.forEach((email) => {
      const name = allEmployeeNames[email] || email.split("@")[0];
      const dept = departments.find((d) =>
        d.memberEmails.map((e) => e.toLowerCase()).includes(email)
      );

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
  }, [loading, role, currentWeekWorklogs, scopeMemberEmails, managerEmails, allEmployeeNames, departments]);

  const operationalNarratives = React.useMemo(() => {
    const risks: Array<{ worklogId: number; employeeEmail: string; employeeName: string; text: string; projectTitle?: string }> = [];
    const nextPlans: Array<{ worklogId: number; employeeEmail: string; employeeName: string; text: string; projectTitle?: string }> = [];
    const recommendations: Array<{ worklogId: number; employeeEmail: string; employeeName: string; text: string; projectTitle?: string }> = [];

    // 1. Lấy từ báo cáo tuần (Weekly Reports) - Của tuần hiện tại
    currentWeekReports.forEach((report) => {
      const { employeeEmail, employeeName } = report;
      // Note: Weekly report model doesn't have direct text fields in current type, 
      // they might be in related worklogs. We assume worklogs cover them.
    });

    // 2. Lấy từ Worklog chi tiết - Của tuần hiện tại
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
  }, [loading, role, currentWeekWorklogs, currentWeekReports]);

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
  }, [role, selectedPeriod]);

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
