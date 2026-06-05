import type { IProject } from "@features/projects";
import type { IWorklog } from "@features/reports";
import type {
  IHomeMonthlyAppendix01Row,
  IHomeMonthlyAppendix02Row,
  IHomeMonthlyDistributionRow,
  IHomeMonthlyReport,
  IHomeMonthlyStatusRow,
  IHomeMonthlyWorkPackageRow,
  IHomeNarrativeItem,
  IHomeWeekRange,
  MonthlyWorkPackageKey,
} from "../models/IHomeDashboard";
import { getMonthPeriodLabel } from "./monthPeriod";

const SYSTEM_MILESTONE_LABELS = [
  "Tư vấn",
  "Làm thầu",
  "Hỗ trợ kỹ thuật",
  "Hoàn thành",
  "Triển khai",
];

const SYSTEM_STATUS_LABELS = [
  "Đang tư vấn",
  "Tạm dừng tư vấn",
  "Trúng thầu",
  "Trượt thầu tài chính",
  "Trượt thầu kỹ thuật",
  "Không nộp thầu",
];

export const WORK_PACKAGE_DEFINITIONS: { key: MonthlyWorkPackageKey; label: string }[] = [
  { key: "KS", label: "Khảo sát, làm rõ" },
  { key: "GP", label: "Đưa ra giải pháp, Sizing/BoM" },
  { key: "BC", label: "Viết BCNCKT/BC" },
  { key: "HT", label: "PoC/Hội thảo" },
  { key: "TS", label: "Xây Specs" },
  { key: "DT", label: "Chuẩn bị HSDT" },
  { key: "HS", label: "Hỗ trợ sau dự án" },
  { key: "TK", label: "Triển khai" },
];

const WORK_PACKAGE_KEYS = WORK_PACKAGE_DEFINITIONS.map((item) => item.key);

export interface IMonthlyReportCategoryConfig {
  milestoneLabels?: string[];
  statusLabels?: string[];
  workPackageDefinitions?: { key: MonthlyWorkPackageKey; label: string }[];
}

interface IBuildMonthlyReportOptions {
  projects: IProject[];
  worklogs: IWorklog[];
  selectedPeriod: IHomeWeekRange;
  scopeLabel: string;
  categoryConfig?: IMonthlyReportCategoryConfig;
  prevWorklogs?: IWorklog[];
  prevPeriod?: IHomeWeekRange;
}

function normalizeEmail(value?: string | null): string {
  return (value || "").trim().toLowerCase();
}

function normalizeText(value?: string | null): string {
  return (value || "").trim();
}

function normalizeForSearch(value?: string | null): string {
  const text = normalizeText(value).toLowerCase();
  const normalized =
    typeof text.normalize === "function"
      ? text.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      : text;

  return normalized.replace(/đ/g, "d").replace(/\s+/g, " ").trim();
}

function roundEffort(value: number): number {
  return Math.round(value * 10) / 10;
}

function createScopeRecord(defaultValue = 0): Record<MonthlyWorkPackageKey, number> {
  return WORK_PACKAGE_KEYS.reduce((acc, key) => {
    acc[key] = defaultValue;
    return acc;
  }, {} as Record<MonthlyWorkPackageKey, number>);
}

function getProjectCode(project?: IProject): string {
  return project?.internalCode || project?.projectCode || project?.syncReference || "";
}

function getProjectLabel(project?: IProject, worklog?: IWorklog): string {
  return project?.title || worklog?.projectTitle || worklog?.planTitle || "Không rõ dự án";
}

function resolveStatusLabel(statusTitle?: string): string {
  const exact = SYSTEM_STATUS_LABELS.find((label) => label === normalizeText(statusTitle));
  return exact || normalizeText(statusTitle) || "Chưa gán";
}

function resolveMilestoneLabel(milestoneTitle?: string): string {
  const exact = SYSTEM_MILESTONE_LABELS.find((label) => label === normalizeText(milestoneTitle));
  return exact || normalizeText(milestoneTitle) || "Chưa gán";
}

function resolveWorkPackageKey(title?: string | null): MonthlyWorkPackageKey | null {
  const raw = normalizeText(title);
  const upper = raw.toUpperCase();
  const exact = WORK_PACKAGE_KEYS.find((key) => upper === key || upper.startsWith(`${key} -`));
  if (exact) return exact;

  const text = normalizeForSearch(raw);
  if (!text) return null;
  if (text.includes("khao sat") || text.includes("lam ro")) return "KS";
  if (text.includes("giai phap") || text.includes("sizing") || text.includes("bom")) return "GP";
  if (text.includes("bcnckt") || text.includes("bao cao")) return "BC";
  if (text.includes("poc") || text.includes("hoi thao")) return "HT";
  if (text.includes("spec")) return "TS";
  if (text.includes("hsdt") || text.includes("du thau")) return "DT";
  if (text.includes("sau du an")) return "HS";
  if (text.includes("trien khai")) return "TK";
  return null;
}

function getWorklogScopeKeys(worklog: IWorklog): MonthlyWorkPackageKey[] {
  const titles = worklog.scopeTitles?.length
    ? worklog.scopeTitles
    : worklog.scope
      ? [worklog.scope]
      : [];
  const keys = titles
    .map(resolveWorkPackageKey)
    .filter((key): key is MonthlyWorkPackageKey => !!key);

  return Array.from(new Set(keys));
}

function resolvePersonnelRole(
  worklog: IWorklog,
  project?: IProject,
): IHomeMonthlyAppendix02Row["role"] {
  const email = normalizeEmail(worklog.employeeEmail);
  if (!email || !project) return "Hỗ trợ";
  if (normalizeEmail(project.leaderEmail) === email) return "Chủ trì";
  return "Hỗ trợ";
}

function isWorklogInPeriod(worklog: IWorklog, selectedPeriod: IHomeWeekRange): boolean {
  return (
    worklog.year === selectedPeriod.year &&
    worklog.week >= selectedPeriod.startWeek &&
    worklog.week <= selectedPeriod.endWeek
  );
}

function createDistributionRow(
  label: string,
  milestoneLabels: string[],
): IHomeMonthlyDistributionRow {
  return {
    label,
    byMilestone: milestoneLabels.reduce<Record<string, number>>((acc, milestone) => {
      acc[milestone] = 0;
      return acc;
    }, {}),
    total: 0,
    sharePercent: 0,
  };
}

function buildDistribution(
  projects: IProject[],
  milestoneLabels: string[],
  getLabel: (project: IProject) => string,
  allProjects?: IProject[],
): IHomeMonthlyDistributionRow[] {
  const rowMap = new Map<string, IHomeMonthlyDistributionRow>();

  // 1. Pre-populate map with standard BUs
  const standardBUs = ["BU1", "BU2", "BU3", "BU4", "BU5", "Khác (Vietlott)"];
  standardBUs.forEach((bu) => {
    if (!rowMap.has(bu)) {
      rowMap.set(bu, createDistributionRow(bu, milestoneLabels));
    }
  });

  // 2. Pre-populate map with any BUs from all active projects
  if (allProjects) {
    allProjects.forEach((project) => {
      const bu = getLabel(project);
      if (bu && !rowMap.has(bu)) {
        rowMap.set(bu, createDistributionRow(bu, milestoneLabels));
      }
    });
  }

  // 3. Count projects in the selected period (with worklogs)
  projects.forEach((project) => {
    const label = getLabel(project);
    const milestone = resolveMilestoneLabel(project.milestoneTitle);
    if (!rowMap.has(label)) {
      rowMap.set(label, createDistributionRow(label, milestoneLabels));
    }
    const row = rowMap.get(label)!;
    row.byMilestone[milestone] = (row.byMilestone[milestone] || 0) + 1;
    row.total += 1;
  });

  const totalProjects = projects.length || 1;
  return Array.from(rowMap.values())
    .map((row) => ({
      ...row,
      sharePercent: Math.round((row.total / totalProjects) * 1000) / 10,
    }))
    .sort((a, b) => {
      if (a.label === b.label) return 0;
      if (a.label.startsWith("Khác")) return 1;
      if (b.label.startsWith("Khác")) return -1;
      return a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: "base" });
    });
}

function collectNarrativeItems(
  worklogs: IWorklog[],
  field: "risk" | "nextPlan" | "recommendation",
  limit: number,
): IHomeNarrativeItem[] {
  const seen = new Set<string>();
  const seenProjectKeys = new Set<string>();

  // Xác định tuần lớn nhất trong các worklog của kỳ báo cáo để lấy giới hạn 4 tuần gần nhất
  const maxWeek = worklogs.reduce((max, w) => (w.week > max ? w.week : max), 0);
  const minWeekThreshold = maxWeek > 0 ? maxWeek - 3 : 0;

  const sorted = [...worklogs]
    .filter((w) => w.week >= minWeekThreshold)
    .sort((a, b) => {
      if (a.year !== b.year) return b.year - a.year;
      if (a.week !== b.week) return b.week - a.week;
      return (b.id || 0) - (a.id || 0);
    });

  const items: IHomeNarrativeItem[] = [];
  for (const worklog of sorted) {
    const content = normalizeText(worklog[field]);
    if (!content) continue;

    // Định danh theo dự án/kế hoạch để chỉ lấy cập nhật mới nhất cho mỗi dự án/kế hoạch
    const projectKey = worklog.projectId
      ? `project-${worklog.projectId}`
      : worklog.planId
        ? `plan-${worklog.planId}`
        : null;

    if (projectKey) {
      if (seenProjectKeys.has(projectKey)) continue;
      seenProjectKeys.add(projectKey);
    }

    const normalizedContent = normalizeForSearch(content);
    if (seen.has(normalizedContent)) continue;
    seen.add(normalizedContent);

    items.push({
      id: `${field}-${worklog.id}`,
      worklogId: worklog.id,
      title: worklog.projectTitle || worklog.planTitle || "Công việc khác",
      content,
      employeeName: worklog.employeeName || worklog.employeeEmail,
      employeeEmail: worklog.employeeEmail,
      week: worklog.week,
      year: worklog.year,
      weekLabel: worklog.weekLabel || `Tuần ${worklog.week}/${worklog.year}`,
    });
    if (items.length >= limit) break;
  }

  return items;
}

function buildAppendix01Rows(
  projects: IProject[],
  projectWorklogs: Map<number, IWorklog[]>,
): IHomeMonthlyAppendix01Row[] {
  return projects.map((project, index) => {
    const latestWorklog = [...(projectWorklogs.get(project.id) || [])].sort((a, b) => {
      if (a.year !== b.year) return b.year - a.year;
      if (a.week !== b.week) return b.week - a.week;
      return (b.id || 0) - (a.id || 0);
    })[0];

    return {
      index: index + 1,
      projectId: project.id,
      projectCode: getProjectCode(project),
      projectTitle: project.title,
      description: project.description || "",
      milestoneTitle: resolveMilestoneLabel(project.milestoneTitle),
      currentProgress: project.currentProgress || "",
      statusTitle: resolveStatusLabel(project.statusTitle),
      customer: project.customer || "",
      businessUnitCode: project.businessUnitCode || "Chưa gán",
      am: project.am || "",
      nextPlan: latestWorklog?.nextPlan || "",
      risk: latestWorklog?.risk || "",
      recommendation: latestWorklog?.recommendation || "",
    };
  });
}

function buildAppendix02Rows(
  worklogs: IWorklog[],
  projectById: Map<number, IProject>,
): IHomeMonthlyAppendix02Row[] {
  const rowMap = new Map<string, IHomeMonthlyAppendix02Row>();

  worklogs
    .filter((worklog) => worklog.activityType === "Project")
    .forEach((worklog) => {
      const project = worklog.projectId ? projectById.get(worklog.projectId) : undefined;
      const employeeEmail = normalizeEmail(worklog.employeeEmail);
      const key = `${worklog.projectId || "unknown"}|${employeeEmail || worklog.employeeName}`;
      if (!rowMap.has(key)) {
        rowMap.set(key, {
          index: 0,
          projectId: worklog.projectId,
          projectCode: getProjectCode(project),
          projectTitle: getProjectLabel(project, worklog),
          description: project?.description || "",
          employeeEmail,
          employeeName: worklog.employeeName || worklog.employeeEmail || "Không rõ",
          role: resolvePersonnelRole(worklog, project),
          customer: project?.customer || "",
          businessUnitCode: project?.businessUnitCode || "Chưa gán",
          am: project?.am || "",
          scopes: createScopeRecord(0),
          efforts: createScopeRecord(0),
          totalEffort: 0,
          worklogCount: 0,
        });
      }

      const row = rowMap.get(key)!;
      const scopeKeys = getWorklogScopeKeys(worklog);
      const splitEffort = scopeKeys.length > 0 ? worklog.effort / scopeKeys.length : 0;
      scopeKeys.forEach((scopeKey) => {
        row.scopes[scopeKey] = 1;
        row.efforts[scopeKey] += splitEffort;
      });
      row.totalEffort += worklog.effort;
      row.worklogCount += 1;
    });

  return Array.from(rowMap.values())
    .map((row, index) => ({
      ...row,
      index: index + 1,
      totalEffort: roundEffort(row.totalEffort),
      efforts: WORK_PACKAGE_KEYS.reduce((acc, key) => {
        acc[key] = roundEffort(row.efforts[key]);
        return acc;
      }, {} as Record<MonthlyWorkPackageKey, number>),
    }))
    .sort((a, b) =>
      a.projectTitle.localeCompare(b.projectTitle) || a.employeeName.localeCompare(b.employeeName),
    )
    .map((row, index) => ({ ...row, index: index + 1 }));
}

export function buildMonthlyReport({
  projects,
  worklogs,
  selectedPeriod,
  scopeLabel,
  categoryConfig,
  prevWorklogs,
  prevPeriod,
}: IBuildMonthlyReportOptions): IHomeMonthlyReport {
  const configuredMilestoneLabels = categoryConfig?.milestoneLabels?.filter(Boolean);
  const configuredStatusLabels = categoryConfig?.statusLabels?.filter(Boolean);
  const configuredWorkPackages = categoryConfig?.workPackageDefinitions?.filter(Boolean);
  const baseMilestoneLabels = configuredMilestoneLabels?.length
    ? configuredMilestoneLabels
    : SYSTEM_MILESTONE_LABELS;
  const baseStatusLabels = configuredStatusLabels?.length
    ? configuredStatusLabels
    : SYSTEM_STATUS_LABELS;
  const workPackageDefinitions = configuredWorkPackages?.length
    ? configuredWorkPackages
    : WORK_PACKAGE_DEFINITIONS;

  const periodWorklogs = worklogs.filter((worklog) => isWorklogInPeriod(worklog, selectedPeriod));
  const projectWorklogs = new Map<number, IWorklog[]>();
  periodWorklogs.forEach((worklog) => {
    if (!worklog.projectId) return;
    const logs = projectWorklogs.get(worklog.projectId) || [];
    logs.push(worklog);
    projectWorklogs.set(worklog.projectId, logs);
  });

  const activeProjects = projects.filter((project) => !project.isDeleted);
  const projectById = new Map(activeProjects.map((project) => [project.id, project]));
  const reportProjectMap = new Map<number, IProject>();

  projectWorklogs.forEach((_logs, projectId) => {
    const project = projectById.get(projectId);
    if (project) reportProjectMap.set(projectId, project);
  });

  const reportProjects = Array.from(reportProjectMap.values()).sort(
    (a, b) => (b.id || 0) - (a.id || 0),
  );
  const reportProjectIds = new Set(reportProjects.map((project) => project.id));
  const milestoneLabels = [...baseMilestoneLabels];
  reportProjects.forEach((project) => {
    const label = resolveMilestoneLabel(project.milestoneTitle);
    if (!milestoneLabels.includes(label)) milestoneLabels.push(label);
  });

  const statusLabels = [...baseStatusLabels];
  reportProjects.forEach((project) => {
    const label = resolveStatusLabel(project.statusTitle);
    if (!statusLabels.includes(label)) statusLabels.push(label);
  });

  const statusRows = milestoneLabels.map<IHomeMonthlyStatusRow>((label) => ({
    label,
    byStatus: statusLabels.reduce<Record<string, number>>((acc, status) => {
      acc[status] = 0;
      return acc;
    }, {}),
    total: 0,
  }));
  const statusRowByMilestone = new Map(statusRows.map((row) => [row.label, row]));
  reportProjects.forEach((project) => {
    const milestone = resolveMilestoneLabel(project.milestoneTitle);
    const status = resolveStatusLabel(project.statusTitle);
    const row = statusRowByMilestone.get(milestone);
    if (!row) return;
    row.byStatus[status] = (row.byStatus[status] || 0) + 1;
    row.total += 1;
  });

  const statusTotals = statusLabels.reduce<Record<string, number> & { total: number }>(
    (acc, status) => {
      acc[status] = statusRows.reduce((sum, row) => sum + (row.byStatus[status] || 0), 0);
      acc.total += acc[status];
      return acc;
    },
    { total: 0 },
  );

  const appendix02Rows = buildAppendix02Rows(periodWorklogs, projectById);
  const workPackageMatrix = workPackageDefinitions.map<IHomeMonthlyWorkPackageRow>((definition) => ({
    ...definition,
    peopleProjectCount: appendix02Rows.reduce(
      (sum, row) => sum + (row.scopes[definition.key] ? 1 : 0),
      0,
    ),
    worklogCount: periodWorklogs.reduce(
      (sum, worklog) => sum + (getWorklogScopeKeys(worklog).includes(definition.key) ? 1 : 0),
      0,
    ),
    effort: roundEffort(
      periodWorklogs.reduce((sum, worklog) => {
        const keys = getWorklogScopeKeys(worklog);
        if (!keys.includes(definition.key) || keys.length === 0) return sum;
        return sum + worklog.effort / keys.length;
      }, 0),
    ),
  }));

  const participantCount = new Set(
    periodWorklogs
      .filter((worklog) => worklog.activityType === "Project")
      .map((worklog) => normalizeEmail(worklog.employeeEmail))
      .filter(Boolean),
  ).size;

  let prevAppendix02Rows: IHomeMonthlyAppendix02Row[] = [];
  if (prevWorklogs && prevPeriod) {
    const prevPeriodWorklogs = prevWorklogs.filter((worklog) => isWorklogInPeriod(worklog, prevPeriod));
    prevAppendix02Rows = buildAppendix02Rows(prevPeriodWorklogs, projectById);
  }

  return {
    periodLabel: getMonthPeriodLabel(selectedPeriod),
    prevPeriodLabel: prevPeriod ? getMonthPeriodLabel(prevPeriod) : undefined,
    scopeLabel,
    totalProjects: reportProjects.length,
    projectsWithWorklogs: Array.from(projectWorklogs.keys()).filter((projectId) =>
      reportProjectIds.has(projectId),
    ).length,
    participantCount,
    totalWorklogs: periodWorklogs.length,
    totalEffort: roundEffort(periodWorklogs.reduce((sum, worklog) => sum + worklog.effort, 0)),
    milestoneLabels,
    statusLabels,
    appendix01Rows: buildAppendix01Rows(reportProjects, projectWorklogs),
    appendix02Rows,
    prevAppendix02Rows: prevAppendix02Rows.length > 0 ? prevAppendix02Rows : undefined,
    statusMatrix: statusRows,
    statusTotals,
    buDistribution: buildDistribution(
      reportProjects,
      milestoneLabels,
      (project) => {
        const bu = project.businessUnitCode?.trim();
        if (!bu) return "Khác (Vietlott)";
        const upper = bu.toUpperCase();
        if (upper === "VIETLOT" || upper === "VIETLOTT" || upper === "KHAC" || upper === "KHÁC") {
          return "Khác (Vietlott)";
        }
        if (upper.startsWith("BU")) {
          return bu;
        }
        return "Khác (Vietlott)";
      },
      projects,
    ),
    workPackageMatrix,
    riskItems: collectNarrativeItems(periodWorklogs, "risk", 8),
    nextPlanItems: collectNarrativeItems(periodWorklogs, "nextPlan", 8),
    recommendationItems: collectNarrativeItems(periodWorklogs, "recommendation", 8),
  };
}
