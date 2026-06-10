import * as React from "react";
import type { IWorklog } from "@features/reports";
import WorklogService from "@features/reports/services/WorklogService";
import type { IWorklogScopeInfo } from "@features/reports/services/WorklogService";
import type { IProject, IProjectScopeInfo } from "@features/projects";
import ProjectService from "@features/projects/services/ProjectService";
import type { ICategory } from "@features/categories";
import DepartmentRepository, { SRMRole, type IDepartmentSPItem } from "@core/repositories/DepartmentRepository";
import type { IHomeWeekRange, IHomeManagerSummary } from "../models/IHomeDashboard";
import { EMPTY_MANAGER_SUMMARY, EMPTY_MONTHLY_REPORT } from "../constants/homeDashboard.constants";
import { buildMonthlyReport, WORK_PACKAGE_DEFINITIONS, type IMonthlyReportCategoryConfig } from "../utils/monthlyReportDashboard";
import { getPreviousPeriod } from "../utils/monthPeriod";
import { safeAction } from "@core/helper";

// ── Helpers ─────────────────────────────────────────────────────────────────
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
    (definition) => raw === definition.key || raw.startsWith(`${definition.key} -`)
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
      new Map(workPackageDefinitions.map((definition) => [definition.key, definition])).values()
    ),
  };
}

const sortProjectsForRole = (
  projects: IProject[],
  role: SRMRole,
  email: string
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

export const useTeamDashboardVM = (
  worklogService: WorklogService,
  projectService: ProjectService,
  deptRepo: DepartmentRepository,
  email: string,
  selectedPeriod: IHomeWeekRange,
  role: SRMRole
) => {
  const [projectsError, setProjectsError] = React.useState<string | null>(null);
  const [managerError, setManagerError] = React.useState<string | null>(null);

  const [trackedProjects, setTrackedProjects] = React.useState<IProject[]>([]);
  const [managerSummary, setManagerSummary] = React.useState<IHomeManagerSummary>(
    EMPTY_MANAGER_SUMMARY
  );
  const [managerWorklogs, setManagerWorklogs] = React.useState<IWorklog[]>([]);
  const [prevManagerWorklogs, setPrevManagerWorklogs] = React.useState<IWorklog[]>([]);
  const [comparisonLoading, setComparisonLoading] = React.useState(false);
  const [monthlyCategoryConfig, setMonthlyCategoryConfig] = React.useState<
    IMonthlyReportCategoryConfig | undefined
  >(undefined);
  const [departments, setDepartments] = React.useState<
    { code: string; title: string; memberEmails: string[] }[]
  >([]);
  const [scopeMemberEmails, setScopeMemberEmails] = React.useState<string[]>([]);
  const [managerEmails, setManagerEmails] = React.useState<Set<string>>(new Set());

  const lastLoadedComparisonPeriodRef = React.useRef<string>("");
  const cachedScopeInfoRef = React.useRef<IWorklogScopeInfo | null>(null);

  const comparisonPeriod = React.useMemo(() => {
    return getPreviousPeriod(selectedPeriod);
  }, [selectedPeriod]);

  // Initial load for configurations
  const loadStaticConfig = React.useCallback(
    async (categoriesData: ICategory[], departmentsData: IDepartmentSPItem[]) => {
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
    },
    []
  );

  const loadProjects = React.useCallback(
    async (
      requestId: number,
      currentRequestIdRef: React.RefObject<number>,
      projectScopeInfo: IProjectScopeInfo | null,
      activeRole?: SRMRole
    ) => {
      if (!email) return;
      setProjectsError(null);

      const projectsResult = await safeAction<IProject[]>(
        () => projectService.getProjectsByScope(email, projectScopeInfo || undefined),
        "Tải danh sách dự án"
      );

      if (currentRequestIdRef.current !== requestId) return;

      if (projectsResult.success) {
        const allProjects = projectsResult.data as IProject[];
        const currentRole = activeRole || projectScopeInfo?.role || role;
        const sortedProjects = sortProjectsForRole(allProjects, currentRole, email);
        setTrackedProjects(sortedProjects);
      } else {
        setProjectsError(projectsResult.error);
      }
    },
    [email, role, projectService]
  );

  const loadTeamData = React.useCallback(
    async (
      requestId: number,
      currentRequestIdRef: React.RefObject<number>,
      isInitialOrForce: boolean,
      scopeMemberEmailsRef: React.MutableRefObject<string[]>,
      scopeInfo: IWorklogScopeInfo,
      activeRole?: SRMRole
    ) => {
      if (!email || !scopeInfo) return { managerWorklogs: [], prevManagerWorklogs: [] };

      cachedScopeInfoRef.current = scopeInfo;
      const currentRole = activeRole || scopeInfo.role || role;
      const isManager = currentRole === SRMRole.Manager;
      const isUnitManager = currentRole === SRMRole.UnitManager;

      if (!isManager && !isUnitManager) return { managerWorklogs: [], prevManagerWorklogs: [] };

      setManagerError(null);
      const { startWeek, endWeek, year } = selectedPeriod;
      const prevPeriod = getPreviousPeriod(selectedPeriod);
      const managerScope = isManager ? "center" : "department";

      let totalHeadcount = 0;
      let memberEmails: string[] = [];

      if (isInitialOrForce) {
        const fetchMembersPromise: Promise<string[]> = isManager
          ? deptRepo.getCenterEmails()
          : (scopeInfo.departmentCode
              ? deptRepo.getEmailsByDeptCode(scopeInfo.departmentCode)
              : Promise.resolve([]));

        const scopeMembersResult = await safeAction<string[]>(() => fetchMembersPromise, "Tải danh sách nhân sự");

        if (currentRequestIdRef.current !== requestId) return { managerWorklogs: [], prevManagerWorklogs: [] };

        if (scopeMembersResult.success) {
          memberEmails = (scopeMembersResult.data || []).map((m: string) => m.toLowerCase());
          totalHeadcount = new Set(memberEmails).size;
        }
        scopeMemberEmailsRef.current = memberEmails;
        setScopeMemberEmails(memberEmails);
      } else {
        memberEmails = scopeMemberEmailsRef.current;
        totalHeadcount = new Set(memberEmails).size;
      }

      const teamResultPromise = safeAction<IWorklog[]>(
        () =>
          worklogService.getWorklogsByWeekRange(startWeek, endWeek, year, email, {
            ...scopeInfo,
            scope: managerScope,
          }),
        "Tải dữ liệu team summary"
      );

      const prevTeamResultPromise = safeAction<IWorklog[]>(
        () =>
          worklogService.getWorklogsByWeekRange(prevPeriod.startWeek, prevPeriod.endWeek, prevPeriod.year, email, {
            ...scopeInfo,
            scope: managerScope,
          }),
        "Tải dữ liệu team summary kỳ trước"
      );

      const [teamRes, prevTeamRes] = await Promise.all([teamResultPromise, prevTeamResultPromise]);

      if (currentRequestIdRef.current !== requestId) return { managerWorklogs: [], prevManagerWorklogs: [] };

      let managerWorklogsData: IWorklog[] = [];
      let prevManagerWorklogsData: IWorklog[] = [];

      if (teamRes.success) {
        const teamLogs = teamRes.data as IWorklog[];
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
        setManagerError(teamRes.error);
      }

      if (prevTeamRes.success) {
        prevManagerWorklogsData = (prevTeamRes.data as IWorklog[]) || [];
        const compPeriodKey = `${prevPeriod.startWeek}-${prevPeriod.endWeek}-${prevPeriod.year}`;
        lastLoadedComparisonPeriodRef.current = compPeriodKey;
      }

      setManagerWorklogs(managerWorklogsData);
      setPrevManagerWorklogs(prevManagerWorklogsData);

      return {
        managerWorklogs: managerWorklogsData,
        prevManagerWorklogs: prevManagerWorklogsData,
      };
    },
    [email, role, selectedPeriod, worklogService, deptRepo]
  );

  const loadComparisonOnly = React.useCallback(
    async (comparePeriod: IHomeWeekRange, activeRole?: SRMRole) => {
      const scopeInfo = cachedScopeInfoRef.current;
      if (!email || !scopeInfo) return;

      const currentRole = activeRole || scopeInfo.role || role;
      const isManager = currentRole === SRMRole.Manager;
      const isUnitManager = currentRole === SRMRole.UnitManager;

      if (!isManager && !isUnitManager) return;

      const compPeriodKey = `${comparePeriod.startWeek}-${comparePeriod.endWeek}-${comparePeriod.year}`;
      if (lastLoadedComparisonPeriodRef.current === compPeriodKey) {
        return;
      }

      const managerScope = isManager ? "center" : "department";
      setComparisonLoading(true);

      try {
        const result = await worklogService.getWorklogsByWeekRange(
          comparePeriod.startWeek,
          comparePeriod.endWeek,
          comparePeriod.year,
          email,
          {
            ...scopeInfo,
            scope: managerScope,
          }
        );
        setPrevManagerWorklogs(result);
        lastLoadedComparisonPeriodRef.current = compPeriodKey;
      } catch (err) {
        console.error("Error loading comparison worklogs:", err);
      } finally {
        setComparisonLoading(false);
      }
    },
    [email, role, worklogService]
  );

  const monthlyReport = React.useMemo(() => {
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
  }, [role, trackedProjects, managerWorklogs, selectedPeriod, monthlyCategoryConfig, prevManagerWorklogs, comparisonPeriod]);

  return {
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
  };
};

export default useTeamDashboardVM;
