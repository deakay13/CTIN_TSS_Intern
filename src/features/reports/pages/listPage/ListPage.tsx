import * as React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import { Callout, DirectionalHint } from "@fluentui/react/lib/Callout";
import { useReportContext } from "../../context/ReportContext";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import { formatEffortWithDayUnit } from "@core/helper";
import WorklogRepository from "../../repositories/WorklogRepository";
import { SidePanel } from "@core/ui/SidePanel";
import {
  SearchBox,
  formControlStyles,
  InlineAlert,
  DataLoader,
  usePagination,
  PaginationControls,
  ConfirmDialog,
  TabBar,
} from "@core/ui";
import type { IWorklog, ActivityType } from "../../models/IWorklog";
import { ACTIVITY_TYPE_LABELS } from "../../models/IWorklog";
import { PAGE_SIZE } from "../../config/constants";
import type { WorklogScope } from "../../services/WorklogService";
import type { WorklogTimeFilterMode, IMyProjectStatus } from "../../viewmodels/useWorklogListVM";
import WeekSelector from "../../components/WeekSelector/WeekSelector";
import WorklogDetailPanel from "../../components/WorklogDetailPanel/WorklogDetailPanel";
import WorklogMobileCard from "../../components/WorklogMobileCard/WorklogMobileCard";
import MyWorkPanel from "../../components/MyWorkPanel/MyWorkPanel";
import WorklogFilterModal from "../../components/WorklogFilterModal/WorklogFilterModal";
import WorklogForm from "../../components/WorklogForm/WorklogForm";
import { formatProjectPerson } from "@features/projects/utils/projectPeople";
import { useIsMobile } from "@core/hooks";
import DepartmentRepository from "@core/repositories/DepartmentRepository";
import { removeVietnameseTones } from "@core/helper";
import styles from "./ListPage.module.scss";



// Desktop type tabs — giữ nguyên như cũ
const DESKTOP_TABS: { key: ActivityType | "All"; label: string }[] = [
  { key: "All", label: "Tất cả" },
  { key: "Project", label: "Dự án" },
  { key: "Learning", label: "Học tập" },
  { key: "Seminar", label: "Hội thảo" },
  { key: "Other", label: "Khác" },
];

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, index) => ({
  value: index + 1,
  label: `Tháng ${index + 1}`,
}));

const QUARTER_OPTIONS = [
  { value: 1, label: "Quý 1" },
  { value: 2, label: "Quý 2" },
  { value: 3, label: "Quý 3" },
  { value: 4, label: "Quý 4" },
];

type WorklogFormPanelState =
  | {
    mode: "create";
    preselectedProjectId?: number;
    preselectedPlanId?: number;
    preselectedActivityType?: ActivityType;
    preselectedWeek?: number;
    preselectedYear?: number;
  }
  | { mode: "edit"; worklogId: number };

type WorklogFormPanelTabId = "project" | "form" | "history";

const formatPanelDate = (value?: string): string => {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString("vi-VN");
};

const formatPanelBudget = (value?: number): string => {
  return typeof value === "number" ? `${value.toLocaleString("vi-VN")} VND` : "—";
};

function matchEmployeeName(empCode: string, employees: { email: string; name: string }[]): string | null {
  const cleanCode = removeVietnameseTones(empCode || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!cleanCode) return null;

  const matchByPrefix = employees.find(e => {
    const prefix = e.email.split("@")[0].toLowerCase().replace(/[^a-z0-9]/g, "");
    return prefix === cleanCode;
  });
  if (matchByPrefix) return matchByPrefix.name;

  const codeWithoutTrailingDigits = cleanCode.replace(/\d+$/, "");
  if (codeWithoutTrailingDigits && codeWithoutTrailingDigits !== cleanCode) {
    const matchByStripped = employees.find(e => {
      const prefix = e.email.split("@")[0].toLowerCase().replace(/[^a-z0-9]/g, "");
      return prefix === codeWithoutTrailingDigits;
    });
    if (matchByStripped) return matchByStripped.name;
  }

  const matchByName = employees.find(e => {
    const cleanName = removeVietnameseTones(e.name).toLowerCase().replace(/[^a-z0-9]/g, "");
    return cleanName === cleanCode;
  });
  if (matchByName) return matchByName.name;

  return null;
}

const ProjectPanelField: React.FC<{
  label: string;
  value: React.ReactNode;
  fullWidth?: boolean;
}> = ({ label, value, fullWidth }) => (
  <div className={`${styles.projectPanelField} ${fullWidth ? styles.projectPanelFieldFull : ""}`}>
    <span className={styles.projectPanelFieldLabel}>{label}</span>
    <div className={styles.projectPanelFieldValue}>{value || "—"}</div>
  </div>
);

const ProjectPanelBadge: React.FC<{
  children: React.ReactNode;
  tone?: "blue" | "green" | "amber" | "gray";
}> = ({ children, tone = "gray" }) => {
  const map: Record<string, string> = {
    blue: styles.projectPanelBadgeBlue,
    green: styles.projectPanelBadgeGreen,
    amber: styles.projectPanelBadgeAmber,
    gray: styles.projectPanelBadgeGray,
  };
  return (
    <span className={`${styles.projectPanelBadge} ${map[tone] || map.gray}`}>
      {children}
    </span>
  );
};

interface IProjectTeamCellProps {
  project: {
    leaderName?: string;
    leaderEmail?: string;
    memberNames?: string[];
    memberEmails?: string[];
  };
}

const ProjectTeamCell: React.FC<IProjectTeamCellProps> = ({ project }) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const triggerRef = React.useRef<HTMLDivElement>(null);

  const leader = project.leaderName || project.leaderEmail || "Chưa có";
  const memberCount = project.memberNames ? project.memberNames.length : 0;
  const memberText = memberCount > 0 ? `${memberCount} Thành viên` : "Chưa có thành viên";

  return (
    <>
      <div
        ref={triggerRef}
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen(!isOpen);
        }}
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 2,
          cursor: "pointer",
          userSelect: "none",
          padding: "4px 8px",
          borderRadius: "4px",
          backgroundColor: isOpen ? "#f3f2f1" : "transparent",
          transition: "background-color 0.2s"
        }}
        title="Bấm để xem chi tiết đội dự án"
      >
        <div style={{ fontWeight: 600, color: "#111827", display: "flex", alignItems: "center", gap: 4 }}>
          <Icon iconName="Contact" style={{ fontSize: 13, color: "#006aad" }} />
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {project.leaderName || "Phụ trách"}
          </span>
        </div>
        <div style={{ fontSize: 11, color: "#475569", display: "flex", alignItems: "center", gap: 4 }}>
          <Icon iconName="People" style={{ fontSize: 13, color: "#475569" }} />
          <span>{memberText}</span>
          <Icon iconName={isOpen ? "ChevronUp" : "ChevronDown"} style={{ fontSize: 9, marginLeft: 2, color: "#94a3b8" }} />
        </div>
      </div>

      {isOpen && (
        <Callout
          target={triggerRef.current}
          onDismiss={() => setIsOpen(false)}
          directionalHint={DirectionalHint.bottomLeftEdge}
          setInitialFocus
          styles={{
            calloutMain: { padding: 0, width: 260, borderRadius: 8, boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)" }
          }}
        >
          {/* Header */}
          <div style={{ padding: "8px 12px", borderBottom: "1px solid #e5e7eb", backgroundColor: "#f9fafb", borderTopLeftRadius: 8, borderTopRightRadius: 8, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>Đội ngũ dự án</span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              style={{ background: "transparent", border: "none", cursor: "pointer", color: "#94a3b8", display: "flex", alignItems: "center", padding: 4 }}
              aria-label="Đóng"
            >
              <Icon iconName="Cancel" style={{ fontSize: 12 }} />
            </button>
          </div>

          {/* Body */}
          <div style={{ padding: "12px", display: "flex", flexDirection: "column", gap: 10, maxHeight: 240, overflowY: "auto" }}>
            {/* Phụ trách */}
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ fontSize: 11, color: "#64748b", fontWeight: 500 }}>PHỤ TRÁCH CHÍNH</span>
              <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 8px", borderRadius: 6, backgroundColor: "#eff6ff", border: "1px solid #bfdbfe" }}>
                <Icon iconName="Contact" style={{ fontSize: 13, color: "#2563eb" }} />
                <span style={{ fontSize: 12, color: "#1e3a8a", fontWeight: 600 }}>{leader}</span>
              </div>
            </div>

            {/* Thành viên */}
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ fontSize: 11, color: "#64748b", fontWeight: 500 }}>THÀNH VIÊN ({memberCount})</span>
              {memberCount === 0 ? (
                <div style={{ fontSize: 12, color: "#94a3b8", fontStyle: "italic", padding: "4px 8px" }}>Chưa có thành viên nào.</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {(project.memberNames || []).map((name, idx) => (
                    <div key={idx} style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 8px", borderRadius: 6, backgroundColor: "#f0fdf4", border: "1px solid #bbf7d0" }}>
                      <Icon iconName="Contact" style={{ fontSize: 12, color: "#16a34a" }} />
                      <span style={{ fontSize: 12, color: "#166534", fontWeight: 500 }}>{name}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Callout>
      )}
    </>
  );
};

const WorklogListPage: React.FC = () => {
  const ctx = useReportContext();
  const navigate = useNavigate();
  const location = useLocation();
  const isMobile = useIsMobile();
  const [employees, setEmployees] = React.useState<{ id: number; name: string; email: string }[]>([]);

  React.useEffect(() => {
    const deptRepo = new DepartmentRepository(ctx.context);
    deptRepo.getAllEmployees()
      .then((data) => setEmployees(data))
      .catch((err) => console.error("Failed to load employees for AM lookup in reports ListPage", err));
  }, [ctx.context]);

  const [deleteTarget, setDeleteTarget] = React.useState<IWorklog | null>(null);
  const [detailItem, setDetailItem] = React.useState<IWorklog | null>(null);
  const [formPanel, setFormPanel] = React.useState<WorklogFormPanelState | null>(null);
  const [formPanelActiveTab, setFormPanelActiveTab] = React.useState<WorklogFormPanelTabId>("form");
  const [isWorklogFormDirty, setIsWorklogFormDirty] = React.useState(false);
  const [showFormCancelConfirm, setShowFormCancelConfirm] = React.useState(false);
  const [highlightedProjectId, setHighlightedProjectId] = React.useState<number | null>(null);
  const [highlightedWorklogId, setHighlightedWorklogId] = React.useState<number | null>(null);

  // Desktop state
  const [desktopSearch, setDesktopSearch] = React.useState("");
  const [desktopTypeTab, setDesktopTypeTab] = React.useState<ActivityType | "All">("All");


  // Mobile state
  const [isFilterOpen, setIsFilterOpen] = React.useState(false);
  const [isSearchOpen, setIsSearchOpen] = React.useState(false);
  const [mobileSearch, setMobileSearch] = React.useState("");
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  // ── Worklog history for project (3rd tab in create panel) ──
  const worklogRepoRef = React.useRef(new WorklogRepository(ctx.context));
  const [projectWorklogs, setProjectWorklogs] = React.useState<IWorklog[]>([]);
  const [projectWorklogsLoading, setProjectWorklogsLoading] = React.useState(false);

  React.useEffect(() => {
    if (!formPanel || formPanel.mode !== "create" || !formPanel.preselectedProjectId) {
      setProjectWorklogs([]);
      return;
    }

    const currentUserEmail = (ctx.currentUser?.email || "").toLowerCase();
    if (!currentUserEmail) {
      setProjectWorklogs([]);
      return;
    }

    setProjectWorklogsLoading(true);
    void worklogRepoRef.current.getByProjectIdForEmployee(
      formPanel.preselectedProjectId,
      currentUserEmail,
    ).then((filtered) => {
      setProjectWorklogs(
        filtered.sort((a, b) => (a.year !== b.year ? b.year - a.year : b.week - a.week)),
      );
    }).catch(() => {
      setProjectWorklogs([]);
    }).finally(() => {
      setProjectWorklogsLoading(false);
    });
  }, [formPanel, ctx.currentUser?.email]);

  // Sync search theo platform
  React.useEffect(() => {
    if (!isMobile) ctx.setSearchTerm(desktopSearch);
  }, [desktopSearch, isMobile]);

  React.useEffect(() => {
    if (isMobile) ctx.setSearchTerm(mobileSearch);
  }, [mobileSearch, isMobile]);

  // Desktop type tab → filterTypes
  React.useEffect(() => {
    if (!isMobile) {
      ctx.setFilterTypes(desktopTypeTab === "All" ? [] : [desktopTypeTab]);
    }
  }, [desktopTypeTab, isMobile]);

  // Focus search khi mở (mobile)
  React.useEffect(() => {
    if (isSearchOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [isSearchOpen]);

  const items = ctx.filteredWorklogs;
  const {
    paginatedItems,
    currentPage,
    totalPages,
    pageSize,
    setCurrentPage,
    setPageSize,
  } = usePagination(items, PAGE_SIZE);

  const {
    paginatedItems: paginatedProjects,
    currentPage: projectCurrentPage,
    totalPages: projectTotalPages,
    pageSize: projectPageSize,
    setCurrentPage: setProjectCurrentPage,
    setPageSize: setProjectPageSize,
  } = usePagination(ctx.myProjectStatuses, PAGE_SIZE);

  const isFirstLoad = ctx.loading && items.length === 0;

  const handleWeekChange = (w: number, y: number): void => {
    ctx.setCurrentWeek(w);
    ctx.setCurrentYear(y);
    setCurrentPage(1);
  };

  const openCreateWorklog = React.useCallback(
    (prefill: Omit<Extract<WorklogFormPanelState, { mode: "create" }>, "mode" | "preselectedWeek" | "preselectedYear"> = {}) => {
      setDetailItem(null);
      setFormPanelActiveTab(prefill.preselectedProjectId ? "project" : "form");
      setFormPanel({
        mode: "create",
        ...prefill,
        preselectedWeek: ctx.currentWeek,
        preselectedYear: ctx.currentYear
      });
    },
    [ctx.currentWeek, ctx.currentYear],
  );

  const openEditWorklog = React.useCallback((worklogId: number) => {
    setDetailItem(null);
    setFormPanelActiveTab("form");
    setFormPanel({ mode: "edit", worklogId });
  }, []);

  const closeFormPanel = React.useCallback(() => {
    if (formPanel) {
      if (formPanel.mode === "edit") {
        const closedId = formPanel.worklogId;
        setHighlightedWorklogId(closedId);
        window.setTimeout(() => {
          setHighlightedWorklogId((current) =>
            current === closedId ? null : current,
          );
        }, 3200);
      } else if (formPanel.mode === "create" && formPanel.preselectedProjectId) {
        const closedId = formPanel.preselectedProjectId;
        setHighlightedProjectId(closedId);
        window.setTimeout(() => {
          setHighlightedProjectId((current) =>
            current === closedId ? null : current,
          );
        }, 3200);
      }
    }
    setFormPanel(null);
    setIsWorklogFormDirty(false);
    setShowFormCancelConfirm(false);
  }, [formPanel]);

  const requestCloseFormPanel = React.useCallback(() => {
    if (isWorklogFormDirty) {
      setShowFormCancelConfirm(true);
    } else {
      closeFormPanel();
    }
  }, [isWorklogFormDirty, closeFormPanel]);

  const handleFormSaved = React.useCallback(() => {
    const shouldKeepWorkTab =
      formPanel?.mode === "create" &&
      (!!formPanel.preselectedProjectId || !!formPanel.preselectedPlanId || !!formPanel.preselectedActivityType);

    if (formPanel) {
      if (formPanel.mode === "edit") {
        const closedId = formPanel.worklogId;
        setHighlightedWorklogId(closedId);
        window.setTimeout(() => {
          setHighlightedWorklogId((current) =>
            current === closedId ? null : current,
          );
        }, 3200);
      } else if (formPanel.mode === "create" && formPanel.preselectedProjectId) {
        const closedId = formPanel.preselectedProjectId;
        setHighlightedProjectId(closedId);
        window.setTimeout(() => {
          setHighlightedProjectId((current) =>
            current === closedId ? null : current,
          );
        }, 3200);
      }
    }

    setFormPanel(null);
    setDetailItem(null);
    if (!shouldKeepWorkTab) {
      ctx.setActiveMainTab("logs");
    }
    void ctx.reload();
  }, [ctx, formPanel]);

  React.useEffect(() => {
    const state = location.state as { highlightProjectId?: number } | null;
    if (state?.highlightProjectId) {
      setHighlightedProjectId(state.highlightProjectId);
      navigate(location.pathname, { replace: true, state: { ...location.state, highlightProjectId: undefined } });
    }
  }, [location.state, navigate]);

  React.useEffect(() => {
    if (highlightedProjectId === null) return;

    const timeoutId = window.setTimeout(() => {
      const selector = `[data-project-id="${highlightedProjectId}"], [data-item-id="${highlightedProjectId}"]`;
      const element = document.querySelector(selector);
      if (element) {
        element.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 500);

    return () => window.clearTimeout(timeoutId);
  }, [highlightedProjectId]);

  const closeDetailItem = React.useCallback(() => {
    if (detailItem) {
      const closedId = detailItem.id;
      setHighlightedWorklogId(closedId);
      window.setTimeout(() => {
        setHighlightedWorklogId((current) =>
          current === closedId ? null : current,
        );
      }, 3200);
    }
    setDetailItem(null);
  }, [detailItem]);

  const getProjectRowStyle = React.useCallback(
    (item: IMyProjectStatus): React.CSSProperties | undefined =>
      highlightedProjectId === item.project.id
        ? {
          backgroundColor: "#eff6ff",
          boxShadow: "inset 3px 0 0 #006aad",
          transition: "background-color 0.2s ease, box-shadow 0.2s ease",
        }
        : undefined,
    [highlightedProjectId],
  );

  const getWorklogRowStyle = React.useCallback(
    (item: IWorklog): React.CSSProperties | undefined =>
      highlightedWorklogId === item.id
        ? {
          backgroundColor: "#eff6ff",
          boxShadow: "inset 3px 0 0 #006aad",
          transition: "background-color 0.2s ease, box-shadow 0.2s ease",
        }
        : undefined,
    [highlightedWorklogId],
  );


  const handleApplyFilter = (
    types: ActivityType[],
    riskOnly: boolean,
    scope: WorklogScope,
    employeeEmail: string | null
  ): void => {
    ctx.setFilterTypes(types);
    ctx.setFilterRiskOnly(riskOnly);
    ctx.setViewScope(scope);
    ctx.setFilterEmployeeEmail(employeeEmail);
    setCurrentPage(1);
  };

  const timeFilterLabel = React.useMemo(() => {
    if (ctx.timeFilterMode === "month") {
      return `Tháng ${ctx.currentMonth}/${ctx.currentYear}`;
    }
    if (ctx.timeFilterMode === "quarter") {
      return `Quý ${ctx.currentQuarter}/${ctx.currentYear}`;
    }
    if (ctx.timeFilterMode === "year") {
      return `Năm ${ctx.currentYear}`;
    }
    return `Tuần ${ctx.currentWeek}/${ctx.currentYear}`;
  }, [
    ctx.timeFilterMode,
    ctx.currentWeek,
    ctx.currentMonth,
    ctx.currentQuarter,
    ctx.currentYear,
  ]);

  const renderTimeControls = (): React.ReactElement => {
    const setMode = (mode: WorklogTimeFilterMode): void => {
      ctx.setTimeFilterMode(mode);
      setCurrentPage(1);
    };

    const setYear = (value: number): void => {
      if (!Number.isFinite(value)) return;
      ctx.setCurrentYear(value);
      setCurrentPage(1);
    };

    return (
      <div className={styles.timeFilterControls}>
        <select
          className={styles.timeFilterSelect}
          value={ctx.timeFilterMode}
          onChange={(event) => setMode(event.target.value as WorklogTimeFilterMode)}
          aria-label="Kiểu lọc thời gian"
        >
          <option value="week">Tuần</option>
          <option value="month">Tháng</option>
          <option value="quarter">Quý</option>
          <option value="year">Năm</option>
        </select>

        {ctx.timeFilterMode === "week" && (
          <WeekSelector
            week={ctx.currentWeek}
            year={ctx.currentYear}
            onChange={handleWeekChange}
          />
        )}

        {ctx.timeFilterMode === "month" && (
          <select
            className={styles.timeFilterSelect}
            value={ctx.currentMonth}
            onChange={(event) => {
              ctx.setCurrentMonth(Number(event.target.value));
              setCurrentPage(1);
            }}
            aria-label="Chọn tháng"
          >
            {MONTH_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        )}

        {ctx.timeFilterMode === "quarter" && (
          <select
            className={styles.timeFilterSelect}
            value={ctx.currentQuarter}
            onChange={(event) => {
              ctx.setCurrentQuarter(Number(event.target.value));
              setCurrentPage(1);
            }}
            aria-label="Chọn quý"
          >
            {QUARTER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        )}

        {ctx.timeFilterMode !== "week" && (
          <input
            className={styles.timeFilterYear}
            type="number"
            value={ctx.currentYear}
            onChange={(event) => setYear(Number(event.target.value))}
            aria-label="Chọn năm"
          />
        )}
      </div>
    );
  };

  // ── Desktop columns (giữ nguyên như cũ) ────────────────────────────────────
  const baseColumns: Column<IWorklog>[] = [
    {
      title: "Loại",
      width: "82px",
      sticky: "left",
      render: (w: IWorklog) => (
        <span className={`${styles.typeBadge} ${w.activityType ? (styles as any)[`type${w.activityType}`] ?? "" : ""}`}>
          {w.activityType ? ACTIVITY_TYPE_LABELS[w.activityType] : "—"}
        </span>
      ),
    },
    {
      title: "Dự án / Kế hoạch",
      width: "176px",
      render: (w: IWorklog) => w.projectTitle || w.planTitle || "—",
    },
    {
      title: "Giai đoạn",
      width: "104px",
      render: (w: IWorklog) => w.phaseTitle || "—",
    },
    {
      title: "Kết quả dự án",
      width: "118px",
      render: (w: IWorklog) => w.statusTitle || "—",
    },
    {
      title: "Công việc thực hiện trong Tuần",
      width: "300px",
      wrapText: true,
      render: (w: IWorklog) => (
        <div className={styles.descCell}>
          {w.risk && <Icon iconName="Warning" className={styles.riskIcon} title="Có rủi ro" />}
          <span>{w.description.length > 120 ? w.description.substring(0, 120) + "..." : w.description}</span>
        </div>
      ),
    },
    {
      title: "Phạm vi",
      width: "96px",
      wrapText: true,
      render: (w: IWorklog) => w.scope || "—",
    },
    {
      title: "Thời lượng",
      width: "78px",
      render: (w: IWorklog) => formatEffortWithDayUnit(w.effort),
    },
    {
      title: "Nhân viên",
      width: "112px",
      render: (w: IWorklog) => w.employeeName,
    },
  ];

  const actionColumn: Column<IWorklog> = {
    title: "Hành động",
    width: "68px",
    sticky: "right",
    right: 0,
    render: (w: IWorklog) =>
      ctx.canEditWorklog(w) ? (
        <div className={styles.actionBtns}>
          <button
            type="button"
            className={styles.actionBtn}
            onClick={(e) => { e.stopPropagation(); openEditWorklog(w.id); }}
            title="Sửa"
          >
            <Icon iconName="Edit" />
          </button>
          <button
            type="button"
            className={`${styles.actionBtn} ${styles.deleteBtn}`}
            onClick={(e) => { e.stopPropagation(); setDeleteTarget(w); }}
            title="Xóa"
          >
            <Icon iconName="Delete" />
          </button>
        </div>
      ) : null,
  };

  const columns: Column<IWorklog>[] = items.some((item) => ctx.canEditWorklog(item))
    ? [...baseColumns, actionColumn]
    : baseColumns;

  // ══════════════════════════════════════════════════════════════════════════
  //  DESKTOP: Project columns (Employee tab "Dự án của tôi")
  // ══════════════════════════════════════════════════════════════════════════
  const projectColumns: Column<IMyProjectStatus>[] = [
    {
      title: "Mã dự án",
      width: "135px",
      sticky: "left",
      render: (s: IMyProjectStatus) => {
        const companyCode = s.project.projectCode?.trim();
        const internalCode = s.project.internalCode?.trim();

        return (
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={{ fontWeight: 700, color: companyCode ? "#059669" : "#2563eb" }}>
              {companyCode || internalCode || "—"}
            </span>
            {companyCode && internalCode && companyCode !== internalCode && (
              <span style={{ fontSize: 11, color: "#6b7280", whiteSpace: "nowrap" }}>
                Mã nội bộ: {internalCode}
              </span>
            )}
            {!companyCode && internalCode && (
              <span style={{ fontSize: 11, color: "#92400e", whiteSpace: "nowrap" }}>
                Chưa có mã Công Ty
              </span>
            )}
          </div>
        );
      },
    },
    {
      title: "Tên dự án",
      width: "210px",
      wrapText: true,
      render: (s: IMyProjectStatus) => (
        <div style={{
          display: "-webkit-box",
          WebkitLineClamp: 2,
          WebkitBoxOrient: "vertical",
          overflow: "hidden",
          textOverflow: "ellipsis"
        }} title={s.project.title}>
          {s.project.title || "—"}
        </div>
      ),
    },
    {
      title: "Mô tả dự án",
      width: "270px",
      wrapText: true,
      render: (s: IMyProjectStatus) => (
        <div style={{
          display: "-webkit-box",
          WebkitLineClamp: 2,
          WebkitBoxOrient: "vertical",
          overflow: "hidden",
          textOverflow: "ellipsis"
        }} title={s.project.description}>
          {s.project.description || "—"}
        </div>
      ),
    },
    {
      title: "Giai đoạn",
      width: "90px",
      render: (s: IMyProjectStatus) => s.project.milestoneTitle || "—",
    },
    {
      title: "Khách hàng",
      width: "100px",
      render: (s: IMyProjectStatus) => s.project.customer || "—",
    },
    {
      title: "Đội dự án",
      width: "150px",
      render: (s: IMyProjectStatus) => (
        <ProjectTeamCell project={s.project} />
      ),
    },
    {
      title: "Kết quả dự án",
      width: "110px",
      wrapText: true,
      render: (s: IMyProjectStatus) => s.project.statusTitle || "—",
    },
    {
      title: "Trạng thái",
      width: "100px",
      render: (s: IMyProjectStatus) => (
        <span style={{
          fontSize: 12, fontWeight: 500, padding: "3px 10px", borderRadius: 12,
          backgroundColor: s.hasWorklogThisWeek ? "#dcfce7" : "#fef3c7",
          color: s.hasWorklogThisWeek ? "#15803d" : "#92400e",
        }}>
          {s.hasWorklogThisWeek ? "✓ Đã báo cáo" : "Chưa báo cáo"}
        </span>
      ),
    },
  ];

  // ══════════════════════════════════════════════════════════════════════════
  //  DESKTOP RENDER
  // ══════════════════════════════════════════════════════════════════════════
  const showWorkTab = true;
  const isLogsTab = ctx.activeMainTab === "logs";

  const renderDesktop = (): React.ReactElement => (
    <div className={styles.listPageWrap}>
      {/* Header */}
      <div className={styles.headerContainer}>
        <div className={styles.headerLayout}>
          <h2 style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Icon iconName="WorkItem" style={{ fontSize: 22, color: "#006aad" }} />
            Dự án của tôi
          </h2>
        </div>

        {/* Main tabs — Employee only */}
        {showWorkTab && (
          <div className={styles.mainTabs}>
            <button
              type="button"
              className={`${styles.mainTab} ${ctx.activeMainTab === "work" ? styles.mainTabActive : ""}`}
              onClick={() => ctx.setActiveMainTab("work")}
            >
              <Icon iconName="ProjectDocument" />
              Dự án của tôi
            </button>
            <button
              type="button"
              className={`${styles.mainTab} ${ctx.activeMainTab === "logs" ? styles.mainTabActive : ""}`}
              onClick={() => ctx.setActiveMainTab("logs")}
            >
              <Icon iconName="BulletedList" />
              Nhật ký
            </button>
          </div>
        )}

        <div className={styles.actions}>
          {renderTimeControls()}
          <div className={styles.rightActions}>
            <SearchBox
              value={desktopSearch}
              onChange={setDesktopSearch}
              placeholder="Tìm kiếm..."
              className={styles.searchWrap}
            />
            {ctx.canCreate && isLogsTab && (
              <button
                type="button"
                className={formControlStyles.buttonPrimary}
                onClick={() => openCreateWorklog()}
              >
                <Icon iconName="Add" style={{ marginRight: 6 }} />
                Tạo mới
              </button>
            )}
            {(ctx.canViewDepartment || ctx.canViewCenter) && (
              <button
                type="button"
                className={formControlStyles.buttonSecondary}
                onClick={() => navigate("/reports/weekly")}
              >
                <Icon iconName="ReportDocument" style={{ marginRight: 6 }} />
                Báo cáo tuần
              </button>
            )}
          </div>
        </div>

        {/* Scope bar + type tabs — logs tab only */}
        {isLogsTab && (
          <>
            <div className={styles.typeTabs}>
              {DESKTOP_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className={`${styles.typeTab} ${desktopTypeTab === tab.key ? styles.typeTabActive : ""}`}
                  onClick={() => { setDesktopTypeTab(tab.key); setCurrentPage(1); }}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* ── Project Tab (Employee only) ── */}
      {ctx.activeMainTab === "work" && showWorkTab && (
        <>
          <div className={styles.tableWrap}>
            <DataTable
              items={paginatedProjects}
              columns={projectColumns}
              loading={ctx.loading && ctx.myProjectStatuses.length === 0}
              compact
              onRowClick={(item: IMyProjectStatus) => openCreateWorklog({ preselectedProjectId: item.project.id })}
              getRowStyle={getProjectRowStyle}
              emptyTitle="Chưa có dự án nào"
              emptyDescription="Bạn chưa được gán vào dự án nào. Liên hệ quản lý để được phân công."
            />

            <PaginationControls
              currentPage={projectCurrentPage}
              totalPages={projectTotalPages}
              pageSize={projectPageSize}
              totalItems={ctx.myProjectStatuses.length}
              onPageChange={setProjectCurrentPage}
              onPageSizeChange={setProjectPageSize}
            />
          </div>
        </>
      )}

      {/* ── Logs Tab ── */}
      {isLogsTab && (
        <>
          <InlineAlert type="error" message={ctx.error} />

          <div className={styles.tableWrap}>
            <DataTable
              items={paginatedItems}
              columns={columns}
              loading={isFirstLoad}
              compact
              onRowClick={(item: IWorklog) => setDetailItem(item)}
              getRowStyle={getWorklogRowStyle}
              emptyTitle="Chưa có nhật ký nào"
              emptyDescription={
                desktopSearch || desktopTypeTab !== "All"
                  ? "Không tìm thấy nhật ký phù hợp."
                  : "Thêm nhật ký mới để bắt đầu ghi nhận công việc."
              }
            />

            <PaginationControls
              currentPage={currentPage}
              totalPages={totalPages}
              pageSize={pageSize}
              totalItems={items.length}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
            />
          </div>
        </>
      )}
    </div>
  );

  // ══════════════════════════════════════════════════════════════════════════
  //  MOBILE TAB: Công việc
  // ══════════════════════════════════════════════════════════════════════════
  const renderMobileWorkTab = (): React.ReactElement => (
    <div className={styles.workTabWrap}>
      <MyWorkPanel
        projectStatuses={ctx.myProjectStatuses}
        planStatuses={ctx.myPlanStatuses}
        currentWeek={ctx.currentWeek}
        currentYear={ctx.currentYear}
        periodLabel={timeFilterLabel}
        pinnedProjectIds={ctx.pinnedProjectIds}
        pinnedPlanIds={ctx.pinnedPlanIds}
        onAddWorklog={(id, type, activityType) => {
          if (type === "project") {
            openCreateWorklog({ preselectedProjectId: id });
          } else {
            openCreateWorklog({
              preselectedPlanId: id,
              preselectedActivityType: activityType,
            });
          }
        }}
        onTogglePin={(type, id) => ctx.togglePin(type, id)}
      />
      {ctx.myProjectStatuses.length === 0 && ctx.myPlanStatuses.length === 0 && !ctx.loading && (
        <div className={styles.emptyState}>
          <Icon iconName="ProjectDocument" className={styles.emptyIcon} />
          <p className={styles.emptyTitle}>Chưa có dự án nào</p>
          <p className={styles.emptyDesc}>
            Bạn chưa được gán vào dự án nào. Liên hệ quản lý để được phân công.
          </p>
        </div>
      )}
    </div>
  );

  // ══════════════════════════════════════════════════════════════════════════
  //  MOBILE TAB: Nhật ký
  // ══════════════════════════════════════════════════════════════════════════
  const renderMobileLogsTab = (): React.ReactElement => (
    <>
      <InlineAlert type="error" message={ctx.error} />

      <div className={styles.mobileList}>
        {paginatedItems.length === 0 && !isFirstLoad ? (
          <div className={styles.emptyState}>
            <Icon iconName="WorkItem" className={styles.emptyIcon} />
            <p className={styles.emptyTitle}>
              {mobileSearch || ctx.activeFilterCount > 0 ? "Không tìm thấy nhật ký phù hợp" : "Chưa có nhật ký nào"}
            </p>
            <p className={styles.emptyDesc}>
              {mobileSearch || ctx.activeFilterCount > 0
                ? "Thử thay đổi bộ lọc hoặc từ khóa tìm kiếm."
                : "Chuyển sang tab \"Công việc\" để thêm báo cáo."}
            </p>
          </div>
        ) : (
          paginatedItems.map((w) => (
            <WorklogMobileCard
              key={w.id}
              item={w}
              canEdit={ctx.canEditWorklog(w)}
              showEmployee={!ctx.isEmployee}
              onEdit={(item) => openEditWorklog(item.id)}
              onDelete={(item) => setDeleteTarget(item)}
              onClick={(item) => setDetailItem(item)}
            />
          ))
        )}
      </div>

      <PaginationControls
        currentPage={currentPage}
        totalPages={totalPages}
        pageSize={pageSize}
        totalItems={items.length}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
      />
    </>
  );

  // ══════════════════════════════════════════════════════════════════════════
  //  MOBILE RENDER
  // ══════════════════════════════════════════════════════════════════════════
  const renderMobile = (): React.ReactElement => (
    <div className={styles.mobilePageWrap}>
      {/* Page Header */}
      <div className={styles.mobilePageHeader}>
        <h2 className={styles.mobilePageTitle}>
          <Icon iconName="WorkItem" className={styles.pageTitleIcon} />
          Dự án của tôi
        </h2>
      </div>

      {/* Main Tabs — chỉ Employee mới thấy tab Công việc */}
      {showWorkTab && (
        <div className={styles.mainTabs}>
          <button
            type="button"
            className={`${styles.mainTab} ${ctx.activeMainTab === "work" ? styles.mainTabActive : ""}`}
            onClick={() => ctx.setActiveMainTab("work")}
          >
            <Icon iconName="ProjectDocument" />
            Công việc
          </button>
          <button
            type="button"
            className={`${styles.mainTab} ${ctx.activeMainTab === "logs" ? styles.mainTabActive : ""}`}
            onClick={() => ctx.setActiveMainTab("logs")}
          >
            <Icon iconName="BulletedList" />
            Nhật ký
          </button>
        </div>
      )}

      {/* Global Mobile Controls (Week + Actions) */}
      <div className={styles.mobileLogsControls}>
        {renderTimeControls()}
        <div className={styles.mobileLogsActions}>
          {(ctx.canViewDepartment || ctx.canViewCenter) && (
            <button
              type="button"
              className={styles.iconBtn}
              onClick={() => navigate("/reports/weekly")}
              title="Báo cáo tuần"
            >
              <Icon iconName="ReportDocument" />
            </button>
          )}
          {/* Hiển thị nút Search ở cả 2 tab, nút Lọc nâng cao chỉ ở tab Nhật ký */}
          <button
            type="button"
            className={`${styles.iconBtn} ${isSearchOpen ? styles.iconBtnActive : ""}`}
            onClick={() => setIsSearchOpen((v) => !v)}
            title="Tìm kiếm"
          >
            <Icon iconName="Search" />
          </button>
          {ctx.activeMainTab === "logs" && (
            <button
              type="button"
              className={`${styles.iconBtn} ${ctx.activeFilterCount > 0 ? styles.iconBtnActive : ""}`}
              onClick={() => setIsFilterOpen(true)}
              title="Lọc nâng cao"
            >
              <Icon iconName="Filter" />
              {ctx.activeFilterCount > 0 && (
                <span className={styles.filterDot}>{ctx.activeFilterCount}</span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Search bar expandable hiển thị khi click icon Search */}
      {isSearchOpen && (
        <div className={styles.searchBar}>
          <Icon iconName="Search" className={styles.searchIcon} />
          <input
            ref={searchInputRef}
            type="text"
            className={styles.searchInput}
            placeholder="Tìm kiếm..."
            value={mobileSearch}
            onChange={(e) => setMobileSearch(e.target.value)}
          />
          {mobileSearch && (
            <button type="button" className={styles.searchClear} onClick={() => setMobileSearch("")}>
              <Icon iconName="Cancel" />
            </button>
          )}
        </div>
      )}

      {/* Active filter chips (chỉ ở tab logs) */}
      {ctx.activeMainTab === "logs" && (ctx.filterTypes.length > 0 || ctx.filterRiskOnly) && (
        <div className={styles.activeFilters}>
          {ctx.filterTypes.map((type) => (
            <span key={type} className={styles.filterChip}>
              {ACTIVITY_TYPE_LABELS[type]}
              <button
                type="button"
                onClick={() => ctx.setFilterTypes(ctx.filterTypes.filter((t) => t !== type))}
              >
                <Icon iconName="Cancel" />
              </button>
            </span>
          ))}
          {ctx.filterRiskOnly && (
            <span className={styles.filterChip}>
              <Icon iconName="Warning" />
              Có rủi ro
              <button type="button" onClick={() => ctx.setFilterRiskOnly(false)}>
                <Icon iconName="Cancel" />
              </button>
            </span>
          )}
        </div>
      )}

      {/* Tab Content */}
      <div className={styles.mobileTabContent}>
        {ctx.activeMainTab === "work" && showWorkTab && renderMobileWorkTab()}
        {(ctx.activeMainTab === "logs" || !showWorkTab) && renderMobileLogsTab()}
      </div>

      {/* FAB */}
      {ctx.canCreate && (
        <button
          type="button"
          className={styles.fab}
          onClick={() => openCreateWorklog()}
          title="Thêm nhật ký mới"
          aria-label="Thêm nhật ký mới"
        >
          <Icon iconName="Add" />
        </button>
      )}
    </div>
  );

  // ── Main ──────────────────────────────────────────────────────────────────
  return (
    <DataLoader
      loading={!ctx.roleResolved || ctx.loading}
      loadingMessage={!ctx.roleResolved ? "Đang kiểm tra phân quyền..." : "Đang tải nhật ký..."}
      hasAccess={ctx.canView}
      accessDeniedMessage="Bạn không có quyền truy cập module Nhật ký công việc."
      showBackButton={false}
    >
      <>
        {!isMobile && renderDesktop()}
        {isMobile && renderMobile()}

        <ConfirmDialog
          open={!!deleteTarget}
          title="Xoá nhật ký công việc"
          subText={deleteTarget ? `Bạn có chắc muốn xoá nhật ký "${deleteTarget.description.length > 50 ? deleteTarget.description.substring(0, 50) + "..." : deleteTarget.description}"? Hành động này không thể hoàn tác.` : ""}
          confirmLabel="Xoá"
          cancelLabel="Huỷ"
          onConfirm={async () => {
            if (deleteTarget) {
              await ctx.handleDelete(deleteTarget.id);
              setDeleteTarget(null);
            }
          }}
          onCancel={() => setDeleteTarget(null)}
        />

        <ConfirmDialog
          open={showFormCancelConfirm}
          title="Bạn có dữ liệu chưa lưu"
          subText="Nếu rời trang bây giờ, toàn bộ thông tin đã nhập sẽ bị mất. Bạn có chắc muốn huỷ?"
          confirmLabel="Đóng và huỷ thay đổi"
          cancelLabel="Tiếp tục báo cáo"
          onConfirm={closeFormPanel}
          onCancel={() => setShowFormCancelConfirm(false)}
        />

        <WorklogDetailPanel
          isOpen={!!detailItem}
          item={detailItem}
          onClose={closeDetailItem}
          canEdit={detailItem ? ctx.canEditWorklog(detailItem) : false}
          onEdit={(item) => openEditWorklog(item.id)}
          onDelete={(item) => {
            setDetailItem(null);
            setDeleteTarget(item);
          }}
        />

        <WorklogFilterModal
          isOpen={isFilterOpen}
          onDismiss={() => setIsFilterOpen(false)}
          filterTypes={ctx.filterTypes}
          filterRiskOnly={ctx.filterRiskOnly}
          viewScope={ctx.viewScope}
          canViewDepartment={ctx.canViewDepartment}
          canViewCenter={ctx.canViewCenter}
          filterEmployeeEmail={ctx.filterEmployeeEmail}
          employeeOptions={ctx.employeeOptions}
          onApply={handleApplyFilter}
        />

        {formPanel && (
          <SidePanel
            isOpen={!!formPanel}
            onClose={closeFormPanel}
            isBlocking={isWorklogFormDirty}
            onCloseAttempt={requestCloseFormPanel}
            title={formPanel.mode === "edit" ? "Chỉnh sửa Nhật ký" : "Tạo Nhật ký"}
            headerIcon={formPanel.mode === "edit" ? "Edit" : undefined}
            width="extra-wide"
          >
            {(() => {
              const preselectedProjectId = formPanel.mode === "create" ? formPanel.preselectedProjectId : undefined;
              const hasProjectTab = formPanel.mode === "create" && !!preselectedProjectId;
              const selectedProject = hasProjectTab
                ? ctx.myProjectStatuses.find((s) => s.project.id === preselectedProjectId)?.project
                : null;

              return (
                <div style={{ display: "flex", flexDirection: "column", height: "100%", minWidth: 0, overflow: "hidden" }}>
                  {hasProjectTab && selectedProject && (
                    <div className={styles.projectPanelTabs}>
                      <TabBar
                        tabs={[
                          { id: "project", label: "Chi tiết dự án" },
                          { id: "form", label: "Báo cáo công việc" },
                          { id: "history", label: "Hoạt động gần đây" },
                        ]}
                        activeId={formPanelActiveTab}
                        onChange={(id) => setFormPanelActiveTab(id as WorklogFormPanelTabId)}
                      />
                    </div>
                  )}

                  <div style={{ flex: 1, minWidth: 0, overflowY: "auto", overflowX: "hidden", display: formPanelActiveTab === "form" || !hasProjectTab ? "block" : "none" }}>
                    <WorklogForm
                      context={ctx.context}
                      worklogId={formPanel.mode === "edit" ? formPanel.worklogId : undefined}
                      preselectedProjectId={preselectedProjectId}
                      preselectedPlanId={formPanel.mode === "create" ? formPanel.preselectedPlanId : undefined}
                      preselectedActivityType={formPanel.mode === "create" ? formPanel.preselectedActivityType : undefined}
                      preselectedWeek={formPanel.mode === "create" ? formPanel.preselectedWeek : undefined}
                      preselectedYear={formPanel.mode === "create" ? formPanel.preselectedYear : undefined}
                      lockPreselectedProject={hasProjectTab}
                      onSaved={handleFormSaved}
                      onCancel={requestCloseFormPanel}
                      onDirtyStateChange={setIsWorklogFormDirty}
                      isActive={formPanelActiveTab === "form" || !hasProjectTab}
                      embedded
                    />
                  </div>

                  {hasProjectTab && (
                    <div style={{ flex: 1, minWidth: 0, overflowY: "auto", overflowX: "hidden", padding: "16px 24px", boxSizing: "border-box", display: formPanelActiveTab === "history" ? "block" : "none" }}>
                      {projectWorklogsLoading ? (
                        <div className={styles.worklogHistoryEmpty}>
                          <Icon iconName="Clock" style={{ fontSize: 32 }} />
                          <span>Đang tải lịch sử...</span>
                        </div>
                      ) : projectWorklogs.length === 0 ? (
                        <div className={styles.worklogHistoryEmpty}>
                          <Icon iconName="DocumentSet" style={{ fontSize: 32 }} />
                          <span>Bạn chưa có nhật ký nào cho dự án này</span>
                        </div>
                      ) : (
                        <>
                          <div className={styles.timelineWrap}>
                            {Array.from(
                              [...projectWorklogs]
                                .sort((a, b) => {
                                  if (a.year !== b.year) return b.year - a.year;
                                  if (a.week !== b.week) return b.week - a.week;
                                  return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
                                })
                                .reduce((acc, w) => {
                                  const key = `${w.year}-W${w.week}`;
                                  if (!acc.has(key)) {
                                    // Transform "Tuần 17 (20/04 - 24/04)" -> "Tuần 17/2026 (20/04 - 24/04)"
                                    const parts = w.weekLabel.split(' ');
                                    const newLabel = parts.length >= 2
                                      ? `${parts[0]} ${parts[1]}/${w.year} ${parts.slice(2).join(' ')}`
                                      : w.weekLabel;
                                    acc.set(key, { label: newLabel, items: [] });
                                  }
                                  acc.get(key)!.items.push(w);
                                  return acc;
                                }, new Map<string, { label: string; items: IWorklog[] }>())
                                .values()
                            ).map((group, gIdx) => (
                              <div key={gIdx} className={styles.weekGroup}>
                                <div className={styles.weekBadge}>{group.label}</div>
                                <div className={styles.weekItems}>
                                  {group.items.map((w) => {
                                    const dateObj = new Date(w.createdAt);
                                    const timeStr = dateObj.toLocaleTimeString("vi-VN", { hour: '2-digit', minute: '2-digit' });
                                    const dateStr = dateObj.toLocaleDateString("vi-VN", { day: '2-digit', month: '2-digit', year: 'numeric' });

                                    return (
                                      <div key={w.id} className={styles.timelineItem}>
                                        <div className={styles.timelineDot} />

                                        <div
                                          className={styles.timelineCard}
                                          onClick={() => setDetailItem(w)}
                                          role="button"
                                          tabIndex={0}
                                        >
                                          {/* ── Header: Time + Badges ── */}
                                          <div className={styles.cardHeader}>
                                            <span className={styles.cardTime}>{timeStr} {dateStr}</span>
                                            {(w.effort > 0 || w.phaseTitle) && (
                                              <div className={styles.cardMeta}>
                                                {w.effort > 0 && (
                                                  <span className={`${styles.historyBadge} ${styles.historyBadgePhase}`}>
                                                    {formatEffortWithDayUnit(w.effort)}
                                                  </span>
                                                )}
                                                {w.phaseTitle && (
                                                  <span className={`${styles.historyBadge} ${styles.historyBadgePhase}`}>
                                                    {w.phaseTitle}
                                                  </span>
                                                )}
                                              </div>
                                            )}
                                          </div>

                                          {/* ── Body ── */}
                                          <div className={styles.cardBody}>
                                            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
                                              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 10px", borderRadius: 999, backgroundColor: "#eff6ff", border: "1px solid #bfdbfe", color: "#1d4ed8", fontSize: 13, fontWeight: 700 }}>
                                                <Icon iconName="Contact" style={{ color: "#2563eb", fontSize: 14 }} />
                                                {w.employeeName || w.employeeEmail || "—"}
                                              </span>
                                            </div>

                                            {w.description && (
                                              <div className={`${styles.statusBlock} ${styles.blockWork}`}>
                                                <div className={styles.statusBlockTitle}>
                                                  <Icon iconName="TaskList" /> Công việc thực hiện trong Tuần:
                                                </div>
                                                <div className={styles.statusBlockContent}>{w.description}</div>
                                              </div>
                                            )}
                                          </div>

                                          {/* ── Status Blocks ── */}
                                          {w.risk && (
                                            <div className={`${styles.statusBlock} ${styles.blockRisk}`}>
                                              <div className={styles.statusBlockTitle}>
                                                <Icon iconName="Warning" /> Rủi ro/Khó khăn:
                                              </div>
                                              <div className={styles.statusBlockContent}>{w.risk}</div>
                                            </div>
                                          )}

                                          {w.recommendation && (
                                            <div className={`${styles.statusBlock} ${styles.blockRec}`}>
                                              <div className={styles.statusBlockTitle}>
                                                <Icon iconName="Lightbulb" /> Đề xuất:
                                              </div>
                                              <div className={styles.statusBlockContent}>{w.recommendation}</div>
                                            </div>
                                          )}

                                          {w.nextPlan && (
                                            <div className={`${styles.statusBlock} ${styles.blockPlan}`}>
                                              <div className={styles.statusBlockTitle}>
                                                <Icon iconName="FastForward" /> Kế hoạch tới:
                                              </div>
                                              <div className={styles.statusBlockContent}>{w.nextPlan}</div>
                                            </div>
                                          )}

                                          {/* ── Footer Badges ── */}
                                          {(w.categoryTitle || w.statusTitle) && (
                                            <div className={styles.cardFooterBadges}>
                                              {w.categoryTitle && (
                                                <span className={`${styles.historyBadge} ${styles.historyBadgeTech}`}>
                                                  {w.categoryTitle}
                                                </span>
                                              )}
                                              {w.statusTitle && (
                                                <span className={`${styles.historyBadge} ${styles.historyBadgeStatus}`}>
                                                  {w.statusTitle}
                                                </span>
                                              )}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {hasProjectTab && selectedProject && (
                    <div style={{ flex: 1, minWidth: 0, overflowY: "auto", overflowX: "hidden", padding: "24px", boxSizing: "border-box", display: formPanelActiveTab === "project" ? "block" : "none" }}>
                      <div className={styles.projectPanelDetailGrid}>
                        <ProjectPanelField
                          label="Mã Công Ty"
                          value={
                            selectedProject.projectCode
                              ? <ProjectPanelBadge tone="green">{selectedProject.projectCode}</ProjectPanelBadge>
                              : <ProjectPanelBadge tone="amber">Chưa có mã Công Ty</ProjectPanelBadge>
                          }
                        />
                        <ProjectPanelField label="Mã nội bộ" value={selectedProject.internalCode || "—"} />
                        <ProjectPanelField label="Tên dự án" value={selectedProject.title || "—"} fullWidth />
                        <ProjectPanelField label="Mô tả" value={selectedProject.description || "—"} fullWidth />
                        <ProjectPanelField
                          label="Giai đoạn"
                          value={<ProjectPanelBadge tone="gray">{selectedProject.milestoneTitle || "—"}</ProjectPanelBadge>}
                        />
                        <ProjectPanelField
                          label="Kết quả dự án"
                          value={<ProjectPanelBadge tone="blue">{selectedProject.statusTitle || "—"}</ProjectPanelBadge>}
                        />
                        <ProjectPanelField label="Khách hàng" value={selectedProject.customer || "—"} />
                        <ProjectPanelField label="BU" value={selectedProject.businessUnitCode || "—"} />
                        <ProjectPanelField label="AM" value={matchEmployeeName(selectedProject.am, employees) || formatProjectPerson(selectedProject.am) || "—"} />
                        <ProjectPanelField label="Phụ trách" value={selectedProject.leaderName || selectedProject.leaderEmail || "—"} />
                        <ProjectPanelField label="Bắt đầu" value={formatPanelDate(selectedProject.startDate)} />
                        <ProjectPanelField label="Ngân sách" value={formatPanelBudget(selectedProject.budget)} />
                        <ProjectPanelField
                          label="Thành viên"
                          value={selectedProject.memberNames?.join(", ") || "—"}
                          fullWidth
                        />
                        <ProjectPanelField
                          label="Công nghệ"
                          value={selectedProject.technologyTitles?.join(", ") || "—"}
                          fullWidth
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </SidePanel>
        )}
      </>
    </DataLoader>
  );
};

export default WorklogListPage;
