import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { ICurrentUser } from "@core/models";
import { WorklogRepository, WeeklyReportRepository, type IWeeklyReport, type IWorklog, WorklogService, getCurrentWeek } from "@features/reports";
import { PlanRepository } from "@features/plans";
import DepartmentRepository, { SRMRole } from "@core/repositories/DepartmentRepository";
import { ProjectRepository, ProjectService, type IProject } from "@features/projects";
import { CategoryRepository, type ICategory } from "@features/categories";
import { safeAction, createLogger } from "@core/helper";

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

  const loadDashboard = React.useCallback(async () => {
    if (!currentUser?.email) return;

    setLoading(true);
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
    setManagerEmails(new Set());
    setAllEmployeeNames({});
    setSelectedProjectId(null);
    setWeeklyReports([]);
    setWeeklyReportsError(null);
    setWeeklyReportsScopeLabel("");
    setCurrentWeekWorklogs([]);
    setCurrentWeekReports([]);

    const email = currentUser.email.toLowerCase();
    const { startWeek, endWeek, year } = selectedPeriod;
    const prevPeriod = getPreviousPeriod(selectedPeriod);
    const periodLabel = getMonthPeriodLabel(selectedPeriod);

    try {
      const [worklogScopeResult, projectScopeResult] = await Promise.allSettled([
        worklogServiceRef.current.getScopeInfo(email),
        projectServiceRef.current.getScopeInfo(email),
      ]);

      if (worklogScopeResult.status === "rejected") {
        throw new Error("Không thể tải thông tin phân quyền người dùng.");
      }

      const scopeInfo = worklogScopeResult.value;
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
            projectServiceRef.current.getProjectsByScope(
              email,
              projectScopeResult.status === "fulfilled"
                ? projectScopeResult.value
                : undefined,
            ),
          "Tải danh sách dự án",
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
        safeAction(
          () => categoryRepoRef.current.getAll(),
          "Tải danh mục báo cáo tháng",
        ),
        safeAction(
          () => deptRepoRef.current.getAllDepartments(),
          "Tải danh sách phòng ban",
        ),
        safeAction(
          () => deptRepoRef.current.getAllEmployeeNames(),
          "Tải ánh xạ tên nhân viên",
        ),
      ];

      let teamResultIndex: number | null = null;
      let prevTeamResultIndex: number | null = null;
      let scopeMembersResultIndex: number | null = null;
      let currentWeekWorklogsIndex: number | null = null;
      let currentWeekReportsIndex: number | null = null;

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
          ),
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
          ),
        );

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
          ),
        );

        const currentWeekInfo = getCurrentWeek();
        promises.push(
          safeAction(
            () =>
              worklogServiceRef.current.getWorklogsByWeekRange(
                currentWeekInfo.week, currentWeekInfo.week, currentWeekInfo.year, email, {
                  ...scopeInfo,
                  scope: managerScope,
                }
              ),
            "Tải dữ liệu worklog tuần hiện tại",
          ),
        );
        currentWeekWorklogsIndex = promises.length - 1;

        promises.push(
          safeAction(
            () =>
              worklogServiceRef.current.getWeeklyReportsByRange(
                currentWeekInfo.week, currentWeekInfo.week, currentWeekInfo.year,
                email,
                scopeInfo
              ),
            "Tải dữ liệu báo cáo tuần hiện tại"
          )
        );
        currentWeekReportsIndex = promises.length - 1;
      }

      const results = await Promise.allSettled(promises);
      let scopedProjects: IProject[] = [];
      let managerWorklogs: IWorklog[] = [];
      let prevManagerWorklogs: IWorklog[] = [];
      const categoriesResult = results[3];
      const monthlyCategoryConfig =
        categoriesResult.status === "fulfilled" && categoriesResult.value.success
          ? buildMonthlyCategoryConfig(categoriesResult.value.data)
          : undefined;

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

      const projectsResult = results[1];
      if (projectsResult.status === "fulfilled") {
        if (projectsResult.value.success) {
          const allProjects = projectsResult.value.data;
          scopedProjects = allProjects;
          const sortedProjects = sortProjectsForRole(allProjects, nextRole, email);
          setTrackedProjects(sortedProjects);
        } else {
          setProjectsError(projectsResult.value.error);
        }
      } else {
        setProjectsError(projectsResult.reason?.message || "Lỗi hệ thống khi tải projects");
      }

      if (isManager || isUnitManager) {
        const teamResult =
          teamResultIndex !== null ? results[teamResultIndex] : null;
        const scopeMembersResult =
          scopeMembersResultIndex !== null ? results[scopeMembersResultIndex] : null;

        let totalHeadcount = 0;
        let memberEmails: string[] = [];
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
        setScopeMemberEmails(memberEmails);

        const employeeNamesResult = results[5];
        if (
          employeeNamesResult &&
          employeeNamesResult.status === "fulfilled" &&
          employeeNamesResult.value.success
        ) {
          setAllEmployeeNames(employeeNamesResult.value.data);
        }

        if (teamResult) {
          if (teamResult.status === "fulfilled") {
            if (teamResult.value.success) {
              const teamLogs = teamResult.value.data;
              managerWorklogs = teamLogs;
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

        const prevTeamResult =
          prevTeamResultIndex !== null ? results[prevTeamResultIndex] : null;
        if (prevTeamResult && prevTeamResult.status === "fulfilled" && prevTeamResult.value.success) {
          prevManagerWorklogs = prevTeamResult.value.data || [];
        }

        setManagerWorklogs(managerWorklogs);
        setPrevManagerWorklogs(prevManagerWorklogs);
        setMonthlyCategoryConfig(monthlyCategoryConfig);

        const departmentsResult = results[4];
        if (departmentsResult.status === "fulfilled" && departmentsResult.value.success) {
          const allDepts = departmentsResult.value.data as any[];
          const centerDept = allDepts.find((d) => d.Code?.toUpperCase() === "TVGP");
          if (centerDept) {
            const childDepts = allDepts.filter((d) => d.ParentDepartment?.Id === centerDept.Id);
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

            // LĐTT
            extractEmails(centerDept.Manager).forEach((e) => allManagerEmails.add(e.toLowerCase()));

            setDepartments(mappedDepts);
            setManagerEmails(allManagerEmails);
          }
        }

        const currentWeekWorklogsResult = currentWeekWorklogsIndex !== null ? results[currentWeekWorklogsIndex] : null;
        if (currentWeekWorklogsResult && currentWeekWorklogsResult.status === "fulfilled" && currentWeekWorklogsResult.value.success) {
          setCurrentWeekWorklogs(currentWeekWorklogsResult.value.data);
        }

        const currentWeekReportsResult = currentWeekReportsIndex !== null ? results[currentWeekReportsIndex] : null;
        if (currentWeekReportsResult && currentWeekReportsResult.status === "fulfilled" && currentWeekReportsResult.value.success) {
          setCurrentWeekReports(currentWeekReportsResult.value.data);
        }
      }

      const weeklyResult = results[2];
      if (weeklyResult.status === "fulfilled") {
        if (weeklyResult.value.success) {
          setWeeklyReports(weeklyResult.value.data);
        } else {
          setWeeklyReportsError(weeklyResult.value.error);
        }
      } else {
        setWeeklyReportsError(weeklyResult.reason?.message || "Lỗi hệ thống khi tải báo cáo tuần");
      }

      // Xử lý logic Category Breakdown
      let breakdownLogs: IWorklog[] = [];
      if (isManager || isUnitManager) {
        const teamResult =
          teamResultIndex !== null ? results[teamResultIndex] : null;
        if (teamResult && teamResult.status === "fulfilled" && teamResult.value.success) {
          breakdownLogs = teamResult.value.data;
        } else {
          setCategoryBreakdownError("Không thể tải dữ liệu team để xây dựng phân nhóm");
        }
      } else {
        if (ownWorklogResult.status === "fulfilled" && ownWorklogResult.value.success) {
          breakdownLogs = ownWorklogResult.value.data;
        } else {
          setCategoryBreakdownError("Không thể tải dữ liệu personal để xây dựng phân nhóm");
        }
      }

      const categoryMap = new Map<number, string>();
      if (categoriesResult && categoriesResult.status === "fulfilled" && categoriesResult.value.success) {
        const categories = categoriesResult.value.data as ICategory[];
        categories.forEach((cat) => {
          if (cat.id && cat.title) {
            categoryMap.set(cat.id, cat.title);
          }
        });
      }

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

      BREAKDOWN_ACTIVITY_TYPES.forEach((activityType) => {
        phaseMaps.set(activityType, new Map<string | number, IHomeCategoryBreakdownItem>());
        statusMaps.set(activityType, new Map<string | number, IHomeCategoryBreakdownItem>());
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

        // Lấy danh sách các công nghệ (tách riêng biệt) của worklog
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

        // Với mỗi công nghệ, cộng dồn vào techRadarMap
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

      const seriesNames = BREAKDOWN_ACTIVITY_TYPES;
      const series = seriesNames.map((name) => ({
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
    if (loading || !currentUser?.email || !comparisonPeriod) return;

    const email = currentUser.email.toLowerCase();
    const isManager = role === SRMRole.Manager;
    const isUnitManager = role === SRMRole.UnitManager;

    if (!isManager && !isUnitManager) return;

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
    missingReporters,
    operationalNarratives,
    reload: loadDashboard,
  };
};

export type UseHomePageVMReturn = ReturnType<typeof useHomePageVM>;
