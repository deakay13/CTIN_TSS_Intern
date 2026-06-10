import type { IWorklog } from "@features/reports";
import type { ICategory } from "@features/categories";
import type {
  IHomeCategoryBreakdown,
  HomeBreakdownActivityType,
  IHomeCategoryBreakdownItem,
} from "../models/IHomeDashboard";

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

function isCategoryGroup(category: ICategory, groupKey: "milestone" | "status" | "scope"): boolean {
  const group = normalizeForSearch(category.group);
  if (groupKey === "milestone") return group.includes("giai doan") || group.includes("cot moc");
  if (groupKey === "status") return group.includes("ket qua") || group === "trang thai";
  return group.includes("pham vi") && group.includes("cong viec");
}

export function transformChartData(
  breakdownLogs: IWorklog[],
  allCategories: ICategory[]
): IHomeCategoryBreakdown {
  const categoryMap = new Map<number, string>();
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
    activityType: IWorklog["activityType"]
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
    }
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
    Project: "Dự án",
    Seminar: "Hội thảo",
    Learning: "Học tập",
    Other: "Khác",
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

  return {
    technology: { metrics, series },
    phase,
    status,
  };
}
