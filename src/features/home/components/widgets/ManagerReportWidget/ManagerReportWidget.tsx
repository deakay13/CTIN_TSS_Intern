import * as React from "react";
import { Icon, Modal, IconButton, Pivot, PivotItem } from "@fluentui/react";
import { InlineAlert } from "@core/ui/InlineAlert";
import ReactApexChart from "react-apexcharts";
import { HomeCell } from "../../ui/HomeCell/HomeCell";
import type { IHomeWidgetProps } from "../../../models/IHomeWidget";
import type {
  IHomeMonthlyDistributionRow,
  IHomeMonthlyReport,
  IHomeNarrativeItem,
  IHomeMonthlyAppendix02Row,
  IHomeWeekRange,
} from "../../../models/IHomeDashboard";
import { useHomeDashboard } from "../../../context/HomeDashboardContext";
import {
  getMonthWeekRange,
  getQuarterWeekRange,
  getYearWeekRange,
} from "../../../utils/monthPeriod";
import styles from "./ManagerReportWidget.module.scss";
import EmployeeWorklogPanel from "@features/reports/components/EmployeeWorklogPanel/EmployeeWorklogPanel";
import type { IWeeklyReport } from "@features/reports";
import { CategoryBreakdownTabsWidget } from "../CategoryBreakdownTabsWidget/CategoryBreakdownTabsWidget";

const ApexChart = ReactApexChart as any;

const WORK_PACKAGE_COLUMNS = ["KS", "GP", "BC", "HT", "TS", "DT", "HS", "TK"] as const;
const CHART_COLORS = ["#2563eb", "#f97316", "#16a34a", "#7c3aed", "#dc2626", "#0891b2", "#ca8a04", "#4f46e5"];
const PERSONNEL_ROLE_SERIES = [
  { key: "owner", label: "Chủ trì", color: "#2563eb" },
  { key: "support", label: "Hỗ trợ", color: "#f97316" },
] as const;

function formatNumber(value: number): string {
  return value.toLocaleString("vi-VN");
}

function formatEffort(value: number): string {
  return `${formatNumber(Math.round(value * 10) / 10)} ngày`;
}

const EmptyText: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className={styles.emptyText}>{children}</p>
);

const Section: React.FC<{
  title: string;
  meta?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, meta, actions, children }) => (
  <section className={styles.section}>
    <div className={styles.sectionHeader}>
      <h3 className={styles.sectionTitle}>{title}</h3>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        {meta ? <span className={styles.sectionMeta}>{meta}</span> : null}
        {actions}
      </div>
    </div>
    {children}
  </section>
);

const KpiCard: React.FC<{
  label: string;
  value: string;
  subLabel?: string;
  iconName: string;
}> = ({ label, value, subLabel, iconName }) => (
  <div className={styles.kpiCard}>
    <div className={styles.kpiLabel}>
      <Icon iconName={iconName} className={styles.kpiIcon} />
      <span>{label}</span>
    </div>
    <strong className={styles.kpiValue}>{value}</strong>
    {subLabel ? <span className={styles.kpiSubLabel}>{subLabel}</span> : null}
  </div>
);

const renderStatusTable = (report: IHomeMonthlyReport): React.ReactElement => {
  const statusLabels = report.statusLabels;

  return (
    <div className={styles.tableScroller}>
      <table className={styles.dataTable}>
        <thead>
          <tr>
            <th className={styles.firstHeaderCell}>Giai đoạn</th>
            {statusLabels.map((label) => (
              <th key={label}>{label}</th>
            ))}
            <th>Tổng</th>
          </tr>
        </thead>
        <tbody>
          {report.statusMatrix.map((row) => (
            <tr key={row.label}>
              <td className={styles.firstCell}>{row.label}</td>
              {statusLabels.map((label) => {
                const val = row.byStatus[label] || 0;
                // Lọc dự án thuộc ô này
                const cellProjects = report.appendix01Rows.filter(
                  (p) => p.milestoneTitle === row.label && p.statusTitle === label
                );
                const tooltip = cellProjects.length > 0
                  ? `Dự án:\n${cellProjects.map((p) => `• ${p.projectTitle} (${p.businessUnitCode})`).join("\n")}`
                  : undefined;

                return (
                  <td
                    key={label}
                    className={val > 0 ? styles.activeCell : styles.zeroCell}
                    title={tooltip}
                  >
                    {val > 0 ? formatNumber(val) : "-"}
                  </td>
                );
              })}
              {/* Row Total cell with tooltip */}
              {(() => {
                const rowProjects = report.appendix01Rows.filter(
                  (p) => p.milestoneTitle === row.label
                );
                const rowTooltip = rowProjects.length > 0
                  ? `Dự án:\n${rowProjects.map((p) => `• ${p.projectTitle} (${p.businessUnitCode})`).join("\n")}`
                  : undefined;
                return (
                  <td
                    className={`${styles.strongCell} ${row.total > 0 ? styles.activeCell : styles.zeroCell}`}
                    title={rowTooltip}
                  >
                    {row.total > 0 ? formatNumber(row.total) : "-"}
                  </td>
                );
              })()}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const renderDistributionTable = (
  title: string,
  report: IHomeMonthlyReport,
): React.ReactElement => {
  const rows = report.buDistribution;
  const milestoneLabels = report.milestoneLabels;

  return (
    <div className={styles.tableScroller}>
      <table className={styles.dataTable} aria-label={title}>
        <thead>
          <tr>
            <th className={styles.firstHeaderCell}>{title}</th>
            {milestoneLabels.map((label) => (
              <th key={label}>{label}</th>
            ))}
            <th>Tổng</th>
            <th>Tỷ trọng</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <td className={styles.firstCell}>{row.label}</td>
              {milestoneLabels.map((label) => {
                const val = row.byMilestone[label] || 0;
                // Lọc dự án thuộc ô này
                const cellProjects = report.appendix01Rows.filter(
                  (p) => p.businessUnitCode === row.label && p.milestoneTitle === label
                );
                const tooltip = cellProjects.length > 0
                  ? `Dự án:\n${cellProjects.map((p) => `• ${p.projectTitle}`).join("\n")}`
                  : undefined;

                return (
                  <td
                    key={label}
                    className={val > 0 ? styles.activeCell : styles.zeroCell}
                    title={tooltip}
                  >
                    {val > 0 ? formatNumber(val) : "-"}
                  </td>
                );
              })}
              {/* Row Total cell with tooltip */}
              {(() => {
                const rowProjects = report.appendix01Rows.filter(
                  (p) => p.businessUnitCode === row.label
                );
                const rowTooltip = rowProjects.length > 0
                  ? `Dự án:\n${rowProjects.map((p) => `• ${p.projectTitle}`).join("\n")}`
                  : undefined;
                return (
                  <td
                    className={`${styles.strongCell} ${row.total > 0 ? styles.activeCell : styles.zeroCell}`}
                    title={rowTooltip}
                  >
                    {row.total > 0 ? formatNumber(row.total) : "-"}
                  </td>
                );
              })()}
              <td>{row.sharePercent}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};



const NarrativeList: React.FC<{
  title: string;
  iconName: string;
  items: IHomeNarrativeItem[];
  variant?: "risk" | "plan" | "recommendation";
  onItemClick: (item: IHomeNarrativeItem) => void;
}> = ({ title, iconName, items, variant, onItemClick }) => {
  const itemClassName = `${styles.narrativeItem} ${styles.narrativeItemInteractive} ${
    variant === "risk"
      ? styles.narrativeRisk
      : variant === "plan"
        ? styles.narrativePlan
        : variant === "recommendation"
          ? styles.narrativeRec
          : ""
  }`;

  return (
    <Section title={title}>
      <div className={styles.narrativeMeta}>
        <Icon iconName={iconName} className={styles.narrativeIcon} />
        <span>{items.length} mục</span>
      </div>
      <div className={styles.narrativeListContainer}>
        {items.length === 0 ? (
          <div className={styles.narrativeEmptyState}>
            <EmptyText>Không có dữ liệu trong kỳ.</EmptyText>
          </div>
        ) : (
          <div className={styles.narrativeList}>
            {items.map((item) => (
              <div id={item.id} key={item.id} className={itemClassName} onClick={() => onItemClick(item)}>
                <div className={styles.narrativeHeader}>
                  <strong>{item.title}</strong>
                  <span>{item.weekLabel}</span>
                </div>
                <p>{item.content}</p>
                <span className={styles.narrativeOwner}>{item.employeeName}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </Section>
  );
};

const copyToClipboard = (text: string) => {
  void navigator.clipboard.writeText(text).then(() => {
    alert("Đã sao chép bảng dữ liệu! Hãy mở Excel và nhấn Ctrl+V để dán.");
  }).catch((err) => {
    console.error("Lỗi khi copy:", err);
  });
};

const copyStatusTable = (report: IHomeMonthlyReport) => {
  const activeLabels = report.statusLabels.filter((label) =>
    report.statusMatrix.some((row) => (row.byStatus[label] || 0) > 0)
  );
  let tsv = "Giai đoạn\t" + activeLabels.join("\t") + "\tTổng\n";
  report.statusMatrix.forEach((row) => {
    const line = [
      row.label,
      ...activeLabels.map((l) => (row.byStatus[l] || 0).toString()),
      row.total.toString()
    ];
    tsv += line.join("\t") + "\n";
  });
  copyToClipboard(tsv);
};

const copyDistributionTable = (report: IHomeMonthlyReport) => {
  const milestoneLabels = report.milestoneLabels;
  let tsv = "BU\t" + milestoneLabels.join("\t") + "\tTổng\tTỷ trọng\n";
  report.buDistribution.forEach((row) => {
    const line = [
      row.label,
      ...milestoneLabels.map((l) => (row.byMilestone[l] || 0).toString()),
      row.total.toString(),
      `${row.sharePercent}%`
    ];
    tsv += line.join("\t") + "\n";
  });
  copyToClipboard(tsv);
};

const copyAppendixTable = (rows: any[]) => {
  let tsv = "Dự án\tNhân sự\tVai trò\tKS\tGP\tBC\tHT\tTS\tDT\tHS\tTK\tEffort\n";
  rows.forEach((row) => {
    const line = [
      row.projectTitle,
      row.employeeName,
      row.role,
      ...WORK_PACKAGE_COLUMNS.map((col) => row.scopes[col] ? "1" : "0"),
      `${Math.round(row.totalEffort * 10) / 10} ngày`
    ];
    tsv += line.join("\t") + "\n";
  });
  copyToClipboard(tsv);
};

const CopyButton: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={styles.copyButton}
    title="Copy bảng này sang Excel"
  >
    <Icon iconName="Copy" style={{ marginRight: 4 }} />
    Copy
  </button>
);

export const ManagerReportWidget: React.FC<IHomeWidgetProps> = ({ size }) => {
  const {
    spContext,
    loading,
    managerError,
    projectsError,
    monthlyReport,
    managerSummary,
    selectedPeriod,
    comparisonPeriod,
    setComparisonPeriod,
    comparisonLoading,
    departments,
    allEmployeeNames,
    departmentCode,
    role,
  } = useHomeDashboard();

  const [selectedDeptCode, setSelectedDeptCode] = React.useState<string>("");
  const [selectedEmails, setSelectedEmails] = React.useState<string[]>([]);
  const [empSearch, setEmpSearch] = React.useState<string>("");
  const [onlyShowActive, setOnlyShowActive] = React.useState<boolean>(false);
  const [zoomFactor, setZoomFactor] = React.useState<number>(1.0);

  const handleToolbarAction = (tool: "zoomin" | "zoomout" | "reset") => {
    if (tool === "zoomin") {
      setZoomFactor((prev) => Math.min(2.0, prev + 0.2));
    } else if (tool === "zoomout") {
      setZoomFactor((prev) => Math.max(0.6, prev - 0.2));
    } else if (tool === "reset") {
      setZoomFactor(1.0);
    }
  };

  // Drag to scroll logic for personnel chart
  const scrollContainerRef = React.useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = React.useState<boolean>(false);
  const [startX, setStartX] = React.useState<number>(0);
  const [scrollLeftState, setScrollLeftState] = React.useState<number>(0);

  const handleMouseDown = (e: React.MouseEvent) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    setIsDragging(true);
    setStartX(e.pageX - container.offsetLeft);
    setScrollLeftState(container.scrollLeft);
  };

  const handleMouseLeave = () => {
    setIsDragging(false);
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    const container = scrollContainerRef.current;
    if (!container) return;
    e.preventDefault();
    const x = e.pageX - container.offsetLeft;
    const walk = (x - startX) * 1.5; // scroll speed multiplier
    container.scrollLeft = scrollLeftState - walk;
  };
  const [empDropdownOpen, setEmpDropdownOpen] = React.useState<boolean>(false);
  const [chartType, setChartType] = React.useState<"bar" | "line">("bar");
  const [compareWithPrev, setCompareWithPrev] = React.useState<boolean>(false);
  const [chartCriteria, setChartCriteria] = React.useState<"role" | "effort">("role");

  // State for side panel to view full worklog details on narrative click
  const [selectedReport, setSelectedReport] = React.useState<IWeeklyReport | null>(null);
  const [isPanelOpen, setIsPanelOpen] = React.useState<boolean>(false);
  const [activeNarrativeTab, setActiveNarrativeTab] = React.useState<"risk" | "plan" | "recommendation">("risk");

  const handleNarrativeClick = React.useCallback((item: IHomeNarrativeItem) => {
    setSelectedReport({
      id: 0,
      week: item.week,
      year: item.year,
      employeeEmail: item.employeeEmail,
      employeeName: item.employeeName,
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
      updatedAt: "",
    });
    setIsPanelOpen(true);
  }, []);

  const dropdownRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setEmpDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  React.useEffect(() => {
    if (selectedReport) {
      setIsPanelOpen(true);
    } else {
      setIsPanelOpen(false);
    }
  }, [selectedReport]);

  React.useEffect(() => {
    const handleScrollToNarrative = (e: any) => {
      const { id } = e.detail;
      setCollapsedZones(prev => ({ ...prev, zone5: false }));
      
      if (id) {
        if (id.startsWith("risk-")) {
          setActiveNarrativeTab("risk");
        } else if (id.startsWith("nextPlan-")) {
          setActiveNarrativeTab("plan");
        } else if (id.startsWith("recommendation-")) {
          setActiveNarrativeTab("recommendation");
        }
      }
      
      // Delay to allow React to render zone 5 if it was collapsed
      setTimeout(() => {
        const el = document.getElementById(id);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          const originalBg = el.style.backgroundColor;
          el.style.transition = "background-color 0.5s ease";
          el.style.backgroundColor = "#fffbeb";
          setTimeout(() => {
            el.style.backgroundColor = originalBg;
            setTimeout(() => { el.style.transition = ""; }, 500);
          }, 2500);
        } else {
          // Fallback to zone 5 header if element not found (e.g. not in the latest snapshot)
          const zone5Header = document.getElementById("zone5-header");
          if (zone5Header) {
            zone5Header.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        }
      }, 150);
    };

    window.addEventListener("SCROLL_TO_NARRATIVE", handleScrollToNarrative);
    return () => window.removeEventListener("SCROLL_TO_NARRATIVE", handleScrollToNarrative);
  }, [setActiveNarrativeTab]);

  React.useEffect(() => {
    setSelectedEmails([]);
    setEmpSearch("");
  }, [selectedDeptCode]);

  const [showAllAppendix02, setShowAllAppendix02] = React.useState(false);
  const [onlyShowUnknownRole, setOnlyShowUnknownRole] = React.useState(false);

  const hasReportData =
    monthlyReport.totalProjects > 0 ||
    monthlyReport.appendix02Rows.length > 0 ||
    monthlyReport.riskItems.length > 0 ||
    monthlyReport.nextPlanItems.length > 0 ||
    monthlyReport.recommendationItems.length > 0;

  const [appendixSearch, setAppendixSearch] = React.useState("");
  const [collapsedZones, setCollapsedZones] = React.useState<Record<string, boolean>>({
    zone2: false,
    zone3: false,
    zone4: false,
    zone5: false,
  });
  const [isAppendixModalOpen, setAppendixModalOpen] = React.useState(false);

  const getFilteredAppendixRows = React.useCallback((rows: any[]) => {
    if (!rows) return [];
    let result = rows;

    if (role === "Manager" && selectedDeptCode) {
      const dept = departments.find((d) => d.code === selectedDeptCode);
      if (dept) {
        const memberEmailsSet = new Set(dept.memberEmails.map((e) => e.toLowerCase().trim()));
        result = result.filter((row) => {
          const email = (row.employeeEmail || "").toLowerCase().trim();
          return memberEmailsSet.has(email);
        });
      }
    }

    if (selectedEmails.length > 0) {
      const selectedSet = new Set(selectedEmails.map((e) => e.toLowerCase().trim()));
      result = result.filter((row) => {
        const email = (row.employeeEmail || "").toLowerCase().trim();
        return selectedSet.has(email);
      });
    }

    return result;
  }, [role, selectedDeptCode, selectedEmails, departments]);

  const allEmployeesInDataset = React.useMemo(() => {
    const map = new Map<string, string>();
    monthlyReport.appendix02Rows.forEach((row) => {
      const email = (row.employeeEmail || "").toLowerCase().trim();
      const name = row.employeeName || row.employeeEmail || "Không rõ";
      if (email) map.set(email, name);
    });
    if (monthlyReport.prevAppendix02Rows) {
      monthlyReport.prevAppendix02Rows.forEach((row) => {
        const email = (row.employeeEmail || "").toLowerCase().trim();
        const name = row.employeeName || row.employeeEmail || "Không rõ";
        if (email) map.set(email, name);
      });
    }
    return Array.from(map.entries()).map(([email, name]) => ({ email, name }));
  }, [monthlyReport.appendix02Rows, monthlyReport.prevAppendix02Rows]);

  const activeDeptEmails = React.useMemo(() => {
    const activeDeptCode = role === "UnitManager" ? departmentCode : selectedDeptCode;
    if (activeDeptCode) {
      const dept = departments.find((d) => d.code === activeDeptCode);
      return dept ? dept.memberEmails.map((e) => e.toLowerCase().trim()) : [];
    } else {
      const emails = new Set<string>();
      departments.forEach((d) => {
        d.memberEmails.forEach((e) => emails.add(e.toLowerCase().trim()));
      });
      return Array.from(emails);
    }
  }, [role, departmentCode, selectedDeptCode, departments]);

  const filteredEmployeesForDropdown = React.useMemo(() => {
    if (onlyShowActive) {
      if (selectedDeptCode === "" && role !== "UnitManager") {
        return allEmployeesInDataset;
      }
      const memberEmailsSet = new Set(activeDeptEmails);
      return allEmployeesInDataset.filter((emp) => memberEmailsSet.has(emp.email));
    } else {
      if (selectedDeptCode === "" && role !== "UnitManager" && activeDeptEmails.length === 0) {
        return allEmployeesInDataset;
      }
      return activeDeptEmails.map((email) => {
        const name = allEmployeeNames?.[email] || email.split("@")[0];
        return { email, name };
      });
    }
  }, [allEmployeesInDataset, activeDeptEmails, allEmployeeNames, onlyShowActive, selectedDeptCode, role]);

  const toggleZone = (zoneKey: string) => {
    setCollapsedZones((prev) => ({
      ...prev,
      [zoneKey]: !prev[zoneKey],
    }));
  };

  const filteredRows = React.useMemo(() => {
    return onlyShowUnknownRole
      ? monthlyReport.appendix02Rows.filter((r) => r.role === "Không xác định")
      : monthlyReport.appendix02Rows;
  }, [monthlyReport.appendix02Rows, onlyShowUnknownRole]);

  const searchFilteredRows = React.useMemo(() => {
    const query = appendixSearch.trim().toLowerCase();
    if (!query) return filteredRows;
    return filteredRows.filter((r) => {
      return (
        (r.projectTitle || "").toLowerCase().includes(query) ||
        (r.employeeName || "").toLowerCase().includes(query) ||
        (r.projectCode || "").toLowerCase().includes(query) ||
        (r.employeeEmail || "").toLowerCase().includes(query)
      );
    });
  }, [filteredRows, appendixSearch]);

  const renderAppendix02Preview = (): React.ReactElement => {
    const displayedRows = showAllAppendix02 || onlyShowUnknownRole || appendixSearch.trim().length > 0
      ? searchFilteredRows
      : searchFilteredRows.slice(0, 12);

    const hasUnknownRole = monthlyReport.appendix02Rows.some((r) => r.role === "Không xác định");
    const unknownCount = monthlyReport.appendix02Rows.filter((r) => r.role === "Không xác định").length;

    return (
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 12, flexWrap: "wrap" }}>
          {/* Search box */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, flex: "1 1 auto", maxWidth: 300, border: "1px solid #d1d5db", borderRadius: 6, padding: "5px 10px", backgroundColor: "#fff" }}>
            <Icon iconName="Search" style={{ color: "#64748b", fontSize: 14 }} />
            <input
              type="text"
              placeholder="Tìm dự án, nhân sự..."
              value={appendixSearch}
              onChange={(e) => setAppendixSearch(e.target.value)}
              style={{
                width: "100%",
                border: "none",
                outline: "none",
                fontSize: 13,
                padding: 0,
                color: "#1e293b"
              }}
            />
            {appendixSearch && (
              <Icon
                iconName="Clear"
                style={{ color: "#64748b", fontSize: 10, cursor: "pointer" }}
                onClick={() => setAppendixSearch("")}
              />
            )}
          </div>

          {hasUnknownRole && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 12px", backgroundColor: "#fef2f2", borderRadius: 6, border: "1px solid #fee2e2" }}>
              <input
                type="checkbox"
                id="chkOnlyShowUnknown"
                checked={onlyShowUnknownRole}
                onChange={(e) => setOnlyShowUnknownRole(e.target.checked)}
                style={{ width: 16, height: 16, cursor: "pointer" }}
              />
              <label
                htmlFor="chkOnlyShowUnknown"
                style={{ fontSize: 12, fontWeight: 600, color: "#991b1b", cursor: "pointer" }}
              >
                Chỉ hiện nhân sự Chưa xác định vai trò ({unknownCount})
              </label>
            </div>
          )}
        </div>
        <div className={styles.tableScroller}>
          <table className={styles.dataTable}>
            <thead>
              <tr>
                <th className={styles.firstHeaderCell}>Dự án</th>
                <th className={styles.firstHeaderCell}>Nhân sự</th>
                <th>Vai trò</th>
                {WORK_PACKAGE_COLUMNS.map((key) => (
                  <th key={key}>{key}</th>
                ))}
                <th>Effort</th>
              </tr>
            </thead>
            <tbody>
              {displayedRows.map((row) => (
                <tr key={`${row.projectId || row.projectTitle}-${row.employeeEmail}`}>
                  <td className={styles.firstCell}>{row.projectTitle}</td>
                  <td className={styles.textCell}>{row.employeeName}</td>
                  <td style={{ color: row.role === "Không xác định" ? "#dc2626" : undefined, fontWeight: row.role === "Không xác định" ? 700 : undefined }}>{row.role}</td>
                  {WORK_PACKAGE_COLUMNS.map((key) => {
                    const hasScope = row.scopes[key] === 1;
                    return (
                      <td key={key} title={formatEffort(row.efforts[key])}>
                        {hasScope ? (
                          <Icon iconName="CheckMark" style={{ color: "#16a34a", fontWeight: "bold" }} />
                        ) : (
                          <span style={{ color: "#94a3b8" }}>-</span>
                        )}
                      </td>
                    );
                  })}
                  <td className={styles.strongCell}>{formatEffort(row.totalEffort)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {searchFilteredRows.length > 12 && !onlyShowUnknownRole && !appendixSearch && (
          <div style={{ display: "flex", justifyContent: "center", marginTop: 12 }}>
            <button
              type="button"
              onClick={() => setShowAllAppendix02(!showAllAppendix02)}
              style={{
                padding: "6px 16px",
                backgroundColor: "#fff",
                border: "1px solid #d1d5db",
                borderRadius: 4,
                fontSize: 12,
                fontWeight: 600,
                color: "#374151",
                cursor: "pointer",
              }}
            >
              {showAllAppendix02
                ? "Thu gọn bớt"
                : `Xem tất cả ${searchFilteredRows.length} dòng`}
            </button>
          </div>
        )}
      </div>
    );
  };


  const chartBase = React.useMemo(() => ({
    grid: { borderColor: "#e5e7eb" },
    dataLabels: { enabled: false },
    legend: { position: "bottom", horizontalAlign: "center", fontSize: "12px" },
  }), []);

  const comparisonPersonnelData = React.useMemo(() => {
    const filteredCurrentRows = getFilteredAppendixRows(monthlyReport.appendix02Rows);
    const filteredPrevRows = getFilteredAppendixRows(monthlyReport.prevAppendix02Rows || []);

    const activeDeptCode = role === "UnitManager" ? departmentCode : selectedDeptCode;

    const currentMap = new Map<string, {
      name: string;
      owner: number;
      support: number;
      total: number;
      effort: number;
    }>();
    filteredCurrentRows.forEach((row) => {
      const key = (row.employeeEmail || "").toLowerCase().trim() || row.employeeName;
      if (!currentMap.has(key)) {
        currentMap.set(key, {
          name: row.employeeName || row.employeeEmail || "Không rõ",
          owner: 0,
          support: 0,
          total: 0,
          effort: 0,
        });
      }
      const item = currentMap.get(key)!;
      if (row.role === "Chủ trì") item.owner += 1;
      else if (row.role === "Hỗ trợ") item.support += 1;
      item.total += 1;
      item.effort += row.totalEffort || 0;
    });

    const prevMap = new Map<string, {
      name: string;
      owner: number;
      support: number;
      total: number;
      effort: number;
    }>();
    filteredPrevRows.forEach((row) => {
      const key = (row.employeeEmail || "").toLowerCase().trim() || row.employeeName;
      if (!prevMap.has(key)) {
        prevMap.set(key, {
          name: row.employeeName || row.employeeEmail || "Không rõ",
          owner: 0,
          support: 0,
          total: 0,
          effort: 0,
        });
      }
      const item = prevMap.get(key)!;
      if (row.role === "Chủ trì") item.owner += 1;
      else if (row.role === "Hỗ trợ") item.support += 1;
      item.total += 1;
      item.effort += row.totalEffort || 0;
    });

    // Inject all department/center members with 0 effort if onlyShowActive is false
    if (!onlyShowActive && activeDeptEmails.length > 0) {
      activeDeptEmails.forEach((cleanEmail) => {
        // Filter by selectedEmails if any are selected
        if (selectedEmails.length > 0 && !selectedEmails.map(e => e.toLowerCase().trim()).includes(cleanEmail)) {
          return;
        }
        const displayName = allEmployeeNames?.[cleanEmail] || cleanEmail.split("@")[0];
        if (!currentMap.has(cleanEmail)) {
          currentMap.set(cleanEmail, {
            name: displayName,
            owner: 0,
            support: 0,
            total: 0,
            effort: 0,
          });
        }
        if (!prevMap.has(cleanEmail)) {
          prevMap.set(cleanEmail, {
            name: displayName,
            owner: 0,
            support: 0,
            total: 0,
            effort: 0,
          });
        }
      });
    }

    const allKeys = compareWithPrev
      ? Array.from(new Set([...Array.from(currentMap.keys()), ...Array.from(prevMap.keys())]))
      : Array.from(currentMap.keys());
    const scoredKeys = allKeys.map((key) => {
      const currTotal = currentMap.get(key)?.total || 0;
      const prevTotal = prevMap.get(key)?.total || 0;
      const currEffort = currentMap.get(key)?.effort || 0;
      const prevEffort = prevMap.get(key)?.effort || 0;
      const name = currentMap.get(key)?.name || prevMap.get(key)?.name || "Không rõ";
      return {
        key,
        name,
        score: chartCriteria === "effort" ? Math.max(currEffort, prevEffort) : Math.max(currTotal, prevTotal),
        totalSum: chartCriteria === "effort" ? currEffort + prevEffort : currTotal + prevTotal
      };
    });

    scoredKeys.sort((a, b) => b.score - a.score || b.totalSum - a.totalSum || a.name.localeCompare(b.name));
    const topKeys = scoredKeys;

    const currentRows = topKeys.map((item) => {
      return currentMap.get(item.key) || {
        name: item.name,
        owner: 0,
        support: 0,
        total: 0,
        effort: 0,
      };
    });

    const prevRows = topKeys.map((item) => {
      return prevMap.get(item.key) || {
        name: item.name,
        owner: 0,
        support: 0,
        total: 0,
        effort: 0,
      };
    });

    return {
      categories: topKeys.map((item) => item.name),
      currentRows,
      prevRows
    };
  }, [getFilteredAppendixRows, monthlyReport.appendix02Rows, monthlyReport.prevAppendix02Rows, selectedEmails, chartCriteria, activeDeptEmails, allEmployeeNames, onlyShowActive, compareWithPrev]);

  const personnelChartConfig = React.useMemo(() => {
    const categories = comparisonPersonnelData.categories;
    const currentRows = comparisonPersonnelData.currentRows;
    const prevRows = comparisonPersonnelData.prevRows;

    const prevPeriodLabel = monthlyReport.prevPeriodLabel || "Kỳ trước";
    const periodLabel = monthlyReport.periodLabel || "Kỳ này";

    const isEffort = chartCriteria === "effort";
    
    const categoriesCount = categories.length;
    let dynamicColumnWidth = "65%";
    if (categoriesCount > 0) {
      const estimatedChartWidth = typeof window !== 'undefined' 
        ? Math.max(320, Math.min(1100, window.innerWidth - 360)) 
        : 800;
      const chartContainerWidth = Math.max(360, categoriesCount * (compareWithPrev ? 140 : 90));
      const actualChartWidth = Math.min(estimatedChartWidth, chartContainerWidth);
      const slotWidth = actualChartWidth / categoriesCount;
      const desiredGroupWidth = compareWithPrev ? 55 : 28;
      
      const percentage = Math.min(85, Math.max(15, (desiredGroupWidth / slotWidth) * 100));
      dynamicColumnWidth = `${percentage}%`;
    }
    
    const yaxisTitle = isEffort ? "Tổng effort (ngày)" : "Số dự án";
    const tooltipFormatter = (value: number) => isEffort ? `${Math.round(value * 10) / 10} ngày` : `${Math.round(value)} dự án`;
    
    let series: any[] = [];
    let colors: string[] = [];

    if (isEffort) {
      colors = compareWithPrev ? ["#94a3b8", "#2563eb"] : ["#0f6cbd"];
      if (compareWithPrev) {
        series = [
          { name: prevPeriodLabel, data: prevRows.map(r => r.effort) },
          { name: periodLabel, data: currentRows.map(r => r.effort) }
        ];
      } else {
        series = [
          { name: "Tổng effort", data: currentRows.map(r => r.effort) }
        ];
      }
    } else {
      if (compareWithPrev) {
        colors = ["#93c5fd", "#fdba74", "#2563eb", "#f97316"];
        if (chartType === "bar") {
          series = [
            { name: `${prevPeriodLabel} - Chủ trì`, group: "prev", data: prevRows.map((row) => row.owner) },
            { name: `${prevPeriodLabel} - Hỗ trợ`, group: "prev", data: prevRows.map((row) => row.support) },
            { name: `${periodLabel} - Chủ trì`, group: "curr", data: currentRows.map((row) => row.owner) },
            { name: `${periodLabel} - Hỗ trợ`, group: "curr", data: currentRows.map((row) => row.support) },
          ];
        } else {
          colors = ["#94a3b8", "#2563eb"];
          series = [
            { name: `${prevPeriodLabel} (Tổng)`, data: prevRows.map((row) => row.total) },
            { name: `${periodLabel} (Tổng)`, data: currentRows.map((row) => row.total) },
          ];
        }
      } else {
        colors = ["#2563eb", "#f97316"];
        if (chartType === "bar") {
          series = [
            { name: "Chủ trì", data: currentRows.map(r => r.owner) },
            { name: "Hỗ trợ", data: currentRows.map(r => r.support) }
          ];
        } else {
          colors = ["#2563eb"];
          series = [
            { name: "Tổng số dự án", data: currentRows.map(r => r.total) }
          ];
        }
      }
    }

    const options: any = {
      ...chartBase,
      chart: { 
        type: chartType, 
        stacked: chartType === "bar" && !isEffort,
        toolbar: {
          show: false
        },
        zoom: {
          enabled: false
        }
      },
      colors: colors,
      plotOptions: { bar: { horizontal: false, borderRadius: 3, columnWidth: dynamicColumnWidth } },
      ...(chartType === "line" ? {
        stroke: { curve: "smooth", width: 3 },
        markers: { size: 5, hover: { size: 7 } },
      } : {}),
      xaxis: {
        categories,
        tickPlacement: "on",
        labels: {
          rotate: -45,
          rotateAlways: true,
          style: { fontSize: "11px", colors: "#334155" },
          trim: true,
        },
      },
      yaxis: {
        min: 0,
        labels: { formatter: (value: number) => isEffort ? Math.round(value * 10) / 10 : Math.round(value) },
        title: { text: yaxisTitle, style: { fontSize: "11px", fontWeight: 600 } }
      },
      tooltip: {
        shared: true,
        intersect: false,
        y: { formatter: tooltipFormatter }
      },
    };

    return { options, series };
  }, [chartBase, comparisonPersonnelData, monthlyReport.prevPeriodLabel, monthlyReport.periodLabel, chartType, chartCriteria, compareWithPrev]);

  const comparisonOptions = React.useMemo(() => {
    if (!selectedPeriod) return [];
    const { periodType, year } = selectedPeriod;

    if (periodType === "quarter") {
      return [
        { key: "q1", text: `Quý 1/${year}`, value: { type: "quarter", val: 1 } },
        { key: "q2", text: `Quý 2/${year}`, value: { type: "quarter", val: 2 } },
        { key: "q3", text: `Quý 3/${year}`, value: { type: "quarter", val: 3 } },
        { key: "q4", text: `Quý 4/${year}`, value: { type: "quarter", val: 4 } },
      ];
    }

    if (periodType === "year") {
      const currentYear = new Date().getFullYear();
      return Array.from({ length: 5 }, (_, i) => currentYear - i).map((y) => ({
        key: `y-${y}`,
        text: `Năm ${y}`,
        value: { type: "year", val: y }
      }));
    }

    // Default to month options (for "month" and "range")
    return Array.from({ length: 12 }, (_, i) => i + 1).map((m) => ({
      key: `m-${m}`,
      text: `Tháng ${m}/${year}`,
      value: { type: "month", val: m }
    }));
  }, [selectedPeriod]);

  const activeComparisonKey = React.useMemo(() => {
    if (!comparisonPeriod) return "";
    const { periodType, month, quarter, year } = comparisonPeriod;
    if (periodType === "quarter" && quarter) return `q${quarter}`;
    if (periodType === "year") return `y-${year}`;
    if (month) return `m-${month}`;
    return "";
  }, [comparisonPeriod]);

  const handleComparePeriodChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selectedKey = e.target.value;
    const option = comparisonOptions.find((opt) => opt.key === selectedKey);
    if (!option || !selectedPeriod) return;

    let nextPeriod: IHomeWeekRange;
    const { type, val } = option.value;
    const { year } = selectedPeriod;

    if (type === "quarter") {
      nextPeriod = getQuarterWeekRange(year, val as 1 | 2 | 3 | 4);
    } else if (type === "year") {
      nextPeriod = getYearWeekRange(val);
    } else {
      nextPeriod = getMonthWeekRange(year, val);
    }

    setComparisonPeriod(nextPeriod);
  };

  const statusChart = React.useMemo(() => ({
    options: {
      ...chartBase,
      chart: { type: "bar", stacked: true, toolbar: { show: false } },
      colors: CHART_COLORS,
      plotOptions: { bar: { borderRadius: 3, columnWidth: "52%" } },
      xaxis: {
        categories: monthlyReport.statusMatrix.map((row) => row.label),
        labels: { rotate: -20, style: { fontSize: "12px", colors: "#334155" }, trim: true },
      },
      yaxis: { min: 0, labels: { formatter: (value: number) => `${Math.round(value)}` } },
      tooltip: { y: { formatter: (value: number) => `${formatNumber(value)} dự án` } },
    },
    series: monthlyReport.statusLabels.map((label) => ({
      name: label,
      data: monthlyReport.statusMatrix.map((row) => row.byStatus[label] || 0),
    })),
  }), [chartBase, monthlyReport.statusLabels, monthlyReport.statusMatrix]);

  const buChart = React.useMemo(() => {
    const allBUs = monthlyReport.buDistribution;
    return {
      options: {
        chart: { type: "donut", toolbar: { show: false } },
        labels: allBUs.map((row) => row.label),
        colors: CHART_COLORS,
        legend: { position: "bottom", fontSize: "12px" },
        dataLabels: { enabled: true, formatter: (value: number) => `${value.toFixed(0)}%` },
        tooltip: { y: { formatter: (value: number) => `${formatNumber(value)} dự án` } },
      },
      series: allBUs.map((row) => row.total),
    };
  }, [monthlyReport.buDistribution]);

  const widgetTitle = React.useMemo(() => {
    if (!selectedPeriod) return "Báo cáo tháng";
    const { periodType } = selectedPeriod;
    if (periodType === "quarter") return "Báo cáo quý";
    if (periodType === "year") return "Báo cáo năm";
    return "Báo cáo tháng";
  }, [selectedPeriod]);

  return (
    <HomeCell
      title={widgetTitle}
      iconName="ReportDocument"
      size={size}
      isLoading={loading}
      isAutoHeight
      emptyMessage={
        !hasReportData && !managerError && !projectsError
          ? "Chưa có dữ liệu báo cáo trong kỳ đã chọn."
          : null
      }
    >
      <div className={styles.reportBody}>
        {(managerError || projectsError) ? (
          <div className={styles.alertStack}>
            {managerError ? <InlineAlert type="error" message={managerError} /> : null}
            {projectsError ? <InlineAlert type="error" message={projectsError} /> : null}
          </div>
        ) : null}

        {/* ══════ Vùng 1: Executive Summary ══════ */}
        <div className={styles.reportHeader}>
          <div>
            <div className={styles.headerLabel}>Kỳ báo cáo</div>
            <div className={styles.headerTitle}>{monthlyReport.periodLabel || "Hiện tại"}</div>
          </div>
          <div className={styles.scopeLabel}>{monthlyReport.scopeLabel || "Quản lý"}</div>
        </div>

        <div className={styles.kpiGrid}>
          <KpiCard
            label="Dự án có phát sinh"
            value={`${formatNumber(monthlyReport.projectsWithWorklogs)} / ${formatNumber(monthlyReport.totalProjects)}`}
            subLabel={monthlyReport.totalProjects > 0 ? `${((monthlyReport.projectsWithWorklogs / monthlyReport.totalProjects) * 100).toFixed(1)}% có worklog` : undefined}
            iconName="ProjectCollection"
          />
          <KpiCard
            label="Nhân sự ghi nhận"
            value={`${formatNumber(monthlyReport.participantCount)} / ${formatNumber(managerSummary.totalHeadcount)}`}
            subLabel={managerSummary.totalHeadcount > 0 ? `${((monthlyReport.participantCount / managerSummary.totalHeadcount) * 100).toFixed(1)}% có worklog` : undefined}
            iconName="People"
          />
          <KpiCard
            label="Tổng effort"
            value={formatEffort(monthlyReport.totalEffort)}
            subLabel={monthlyReport.participantCount > 0 ? `Bình quân ${formatEffort(monthlyReport.totalEffort / monthlyReport.participantCount)} / người` : undefined}
            iconName="SpeedHigh"
          />
          <KpiCard
            label="Worklog"
            value={formatNumber(monthlyReport.totalWorklogs)}
            subLabel={`${formatNumber(monthlyReport.riskItems.length)} rủi ro · ${formatNumber(monthlyReport.recommendationItems.length)} kiến nghị`}
            iconName="Clock"
          />
        </div>

        {/* ══════ Vùng 2: Tổng quan dự án ══════ */}
        <div
          className={styles.zoneHeader}
          onClick={() => toggleZone("zone2")}
          style={{ cursor: "pointer", userSelect: "none" }}
        >
          <Icon iconName="ProjectCollection" className={styles.zoneIcon} />
          <span style={{ flex: 1 }}>Tổng quan dự án</span>
          <Icon iconName={collapsedZones.zone2 ? "ChevronDown" : "ChevronUp"} style={{ fontSize: 12, color: "#64748b" }} />
        </div>

        {!collapsedZones.zone2 && (
          <>
            <div className={styles.tablePairGrid}>
              <Section title="Trạng thái theo giai đoạn">
                {monthlyReport.statusMatrix.length > 0 ? (
                  <ApexChart
                    options={statusChart.options as any}
                    series={statusChart.series}
                    type="bar"
                    height={280}
                  />
                ) : <EmptyText>Không có dữ liệu dự án trong kỳ.</EmptyText>}
              </Section>

              <Section
                title="Bảng trạng thái dự án"
                actions={<CopyButton onClick={() => copyStatusTable(monthlyReport)} />}
              >
                {monthlyReport.statusMatrix.length > 0
                  ? renderStatusTable(monthlyReport)
                  : <EmptyText>Không có dữ liệu dự án trong kỳ.</EmptyText>}
              </Section>
            </div>

            <div className={styles.tablePairGrid}>
              <Section title="Phân bổ theo BU">
                {monthlyReport.buDistribution.length > 0 ? (
                  <ApexChart
                    options={buChart.options as any}
                    series={buChart.series}
                    type="donut"
                    height={260}
                  />
                ) : <EmptyText>Không có dữ liệu BU trong kỳ.</EmptyText>}
              </Section>

              <Section
                title="Bảng phân bổ theo BU"
                actions={<CopyButton onClick={() => copyDistributionTable(monthlyReport)} />}
              >
                {monthlyReport.buDistribution.length > 0
                  ? renderDistributionTable("BU", monthlyReport)
                  : <EmptyText>Không có dữ liệu BU trong kỳ.</EmptyText>}
              </Section>
            </div>
          </>
        )}

        {/* ══════ Vùng 3: Phân bổ nhân sự theo vai trò ══════ */}
        <div
          className={styles.zoneHeader}
          onClick={() => toggleZone("zone3")}
          style={{ cursor: "pointer", userSelect: "none" }}
        >
          <Icon iconName="BarChartHorizontal" className={styles.zoneIcon} />
          <span style={{ flex: 1 }}>Phân bổ nhân sự</span>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setAppendixModalOpen(true); }}
            style={{
              marginRight: 12,
              padding: "4px 10px",
              fontSize: 11,
              fontWeight: 600,
              backgroundColor: "#f0f6ff",
              color: "#0f6cbd",
              border: "1px solid #c7e0f4",
              borderRadius: 4,
              cursor: "pointer",
              display: "flex",
              alignItems: "center"
            }}
          >
            <Icon iconName="TableComputed" style={{ marginRight: 6 }} />
            Bảng kê chi tiết
          </button>
          <Icon iconName={collapsedZones.zone3 ? "ChevronDown" : "ChevronUp"} style={{ fontSize: 12, color: "#64748b" }} />
        </div>

        {!collapsedZones.zone3 && (
          <>
            <Section
              title="Phân bổ theo nhân sự"
            >
                {/* ── Bộ lọc phòng ban & nhân sự động ── */}
                <div className={styles.filterBar}>
                  {/* Lọc theo Phòng ban (chỉ hiện với Manager) */}
                  {role === "Manager" && (
                    <div className={styles.filterGroup}>
                      <span className={styles.filterLabel}>Phòng ban:</span>
                      <select
                        value={selectedDeptCode}
                        onChange={(e) => setSelectedDeptCode(e.target.value)}
                        className={styles.compareSelect}
                      >
                        <option value="">Toàn trung tâm</option>
                        {departments.map((d) => (
                          <option key={d.code} value={d.code}>
                            {d.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Lọc theo Nhân sự */}
                  <div className={styles.filterGroup}>
                    <span className={styles.filterLabel}>Nhân sự:</span>
                    <div className={styles.multiSelectContainer} ref={dropdownRef}>
                      <button
                        type="button"
                        className={styles.multiSelectTrigger}
                        onClick={() => setEmpDropdownOpen(!empDropdownOpen)}
                      >
                        <span>
                          {selectedEmails.length > 0
                            ? `Đang chọn ${selectedEmails.length} người`
                            : "Chọn nhân sự..."}
                        </span>
                        <Icon iconName={empDropdownOpen ? "ChevronUp" : "ChevronDown"} style={{ fontSize: 10 }} />
                      </button>

                      {empDropdownOpen && (
                        <div className={styles.multiSelectDropdown}>
                          <input
                            type="text"
                            placeholder="Tìm nhanh..."
                            className={styles.searchBox}
                            value={empSearch}
                            onChange={(e) => setEmpSearch(e.target.value)}
                          />
                          <div className={styles.checkboxList}>
                            {filteredEmployeesForDropdown
                              .filter((emp) =>
                                emp.name.toLowerCase().includes(empSearch.toLowerCase()) ||
                                emp.email.toLowerCase().includes(empSearch.toLowerCase())
                              )
                              .map((emp) => {
                                const isChecked = selectedEmails.includes(emp.email);
                                return (
                                  <label key={emp.email} className={styles.checkboxItem}>
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() => {
                                        if (isChecked) {
                                          setSelectedEmails(selectedEmails.filter((e) => e !== emp.email));
                                        } else {
                                          setSelectedEmails([...selectedEmails, emp.email]);
                                        }
                                      }}
                                    />
                                    <span>{emp.name}</span>
                                  </label>
                                );
                              })}
                            {filteredEmployeesForDropdown.length === 0 && (
                              <span style={{ fontSize: 11, color: "#94a3b8", padding: "4px 8px" }}>
                                Không có dữ liệu nhân sự.
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Toggle chỉ hiển thị nhân sự có dữ liệu */}
                  <div className={styles.filterGroup}>
                    <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#334155", fontWeight: 600, cursor: "pointer", userSelect: "none" }}>
                      <input
                        type="checkbox"
                        checked={onlyShowActive}
                        onChange={(e) => setOnlyShowActive(e.target.checked)}
                        style={{ width: 15, height: 15, margin: 0, cursor: "pointer" }}
                      />
                      <span>Chỉ hiển thị nhân sự có dữ liệu</span>
                    </label>
                  </div>

                  {/* Toggle loại biểu đồ (Cột ⇄ Dây) */}
                  <div className={styles.filterGroup} style={{ marginLeft: "auto" }}>
                      {/* Bộ nút chọn Tiêu chí, So sánh, Dạng biểu đồ đưa vào chung nhóm bên phải */}
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ fontSize: 12, fontWeight: 600, color: "#64748b" }}>Tiêu chí:</span>
                        <select
                          value={chartCriteria}
                          onChange={(e) => setChartCriteria(e.target.value as "role" | "effort")}
                          className={styles.compareSelect}
                        >
                          <option value="effort">Tổng Effort</option>
                          <option value="role">Vai trò</option>
                        </select>

                        <label style={{ display: "flex", alignItems: "center", gap: 4, marginLeft: 8, fontSize: 12, color: "#334155", fontWeight: 600, cursor: "pointer" }}>
                          <input
                            type="checkbox"
                            checked={compareWithPrev}
                            onChange={(e) => setCompareWithPrev(e.target.checked)}
                            style={{ margin: 0, cursor: "pointer" }}
                          />
                          So sánh
                        </label>

                        {compareWithPrev && comparisonPeriod && (
                          <>
                            {comparisonLoading && (
                              <span style={{ fontSize: 11, fontWeight: 600, color: "#2563eb", fontStyle: "italic", marginLeft: 8, marginRight: 4 }}>
                                Đang tải...
                              </span>
                            )}
                            <select
                              value={activeComparisonKey}
                              onChange={handleComparePeriodChange}
                              className={styles.compareSelect}
                            >
                              {comparisonOptions.map((opt) => (
                                <option key={opt.key} value={opt.key}>
                                  {opt.text}
                                </option>
                              ))}
                            </select>
                          </>
                        )}
                        
                        <div className={styles.chartToggleContainer} style={{ marginLeft: 8 }}>
                          <button
                            type="button"
                            title="Biểu đồ cột"
                            className={`${styles.chartToggleButton} ${chartType === "bar" ? styles.active : ""}`}
                            onClick={() => setChartType("bar")}
                          >
                            <Icon iconName="BarChartVertical" style={{ fontSize: 14 }} />
                          </button>
                          <button
                            type="button"
                            title="Biểu đồ dây"
                            className={`${styles.chartToggleButton} ${chartType === "line" ? styles.active : ""}`}
                            onClick={() => setChartType("line")}
                          >
                            <Icon iconName="Timeline" style={{ fontSize: 14 }} />
                          </button>
                        </div>

                        {/* Custom Chart Navigation Toolbar */}
                        <div className={styles.chartToggleContainer} style={{ marginLeft: 8 }}>
                          <button
                            type="button"
                            title="Phóng to"
                            className={styles.chartToggleButton}
                            onClick={() => handleToolbarAction("zoomin")}
                          >
                            <Icon iconName="ZoomIn" style={{ fontSize: 13 }} />
                          </button>
                          <button
                            type="button"
                            title="Thu nhỏ"
                            className={styles.chartToggleButton}
                            onClick={() => handleToolbarAction("zoomout")}
                          >
                            <Icon iconName="ZoomOut" style={{ fontSize: 13 }} />
                          </button>
                          <button
                            type="button"
                            title="Đặt lại"
                            className={styles.chartToggleButton}
                            onClick={() => handleToolbarAction("reset")}
                          >
                            <Icon iconName="Refresh" style={{ fontSize: 13 }} />
                          </button>
                        </div>
                      </div>
                  </div>
                </div>

                {/* Danh sách nhãn nhân sự đã chọn */}
                {selectedEmails.length > 0 && (
                  <div className={styles.tagsContainer}>
                    {selectedEmails.map((email) => {
                      const emp = allEmployeesInDataset.find((e) => e.email === email);
                      const label = emp ? emp.name : email;
                      return (
                        <span key={email} className={styles.tagChip}>
                          <span>{label}</span>
                          <span
                            className={styles.tagClose}
                            onClick={() => setSelectedEmails(selectedEmails.filter((e) => e !== email))}
                          >
                            ×
                          </span>
                        </span>
                      );
                    })}
                    <button
                      type="button"
                      style={{ border: "none", background: "none", fontSize: 11, color: "#dc2626", fontWeight: 600, cursor: "pointer", padding: "4px 6px" }}
                      onClick={() => setSelectedEmails([])}
                    >
                      Xoá tất cả chọn
                    </button>
                  </div>
                )}

                <div
                  ref={scrollContainerRef}
                  className={styles.chartScrollContainer}
                  onMouseDown={handleMouseDown}
                  onMouseLeave={handleMouseLeave}
                  onMouseUp={handleMouseUp}
                  onMouseMove={handleMouseMove}
                  style={{ cursor: isDragging ? "grabbing" : "grab" }}
                >
                  <div
                    className={styles.chartWrapper}
                    style={{
                      width: "100%",
                      maxWidth: comparisonPersonnelData.categories.length > 0
                        ? `${Math.max(360, comparisonPersonnelData.categories.length * (compareWithPrev ? 140 : 90) * zoomFactor)}px`
                        : "100%",
                      margin: "0 auto",
                      pointerEvents: isDragging ? "none" : "auto"
                    }}
                  >
                    {comparisonPersonnelData.categories.length > 0 ? (
                      <ApexChart
                        options={personnelChartConfig.options as any}
                        series={personnelChartConfig.series}
                        type={chartType}
                        height={320}
                      />
                    ) : (
                      <div style={{ height: 320, display: "flex", alignItems: "center", justifyContent: "center", border: "1px dashed #cbd5e1", borderRadius: 6, backgroundColor: "#f8fafc" }}>
                        <EmptyText>Không có dữ liệu nhân sự kỳ này.</EmptyText>
                      </div>
                    )}
                  </div>
                </div>
              </Section>

          </>
        )}

        {/* ══════ Vùng 4: Popup Phụ lục 02 ══════ */}
        <Modal
          isOpen={isAppendixModalOpen}
          onDismiss={() => setAppendixModalOpen(false)}
          isBlocking={false}
          styles={{
            main: {
              minWidth: 900,
              maxWidth: "90vw",
              minHeight: 500,
              maxHeight: "90vh",
              display: "flex",
              flexDirection: "column",
              borderRadius: 8,
              padding: 24,
              backgroundColor: "#f8fafc"
            }
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <h3 style={{ margin: 0, fontSize: 18, color: "#1e293b", fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
              <Icon iconName="TableComputed" style={{ color: "#0f6cbd" }} />
              Phụ lục 02 - Nhân sự theo dự án
            </h3>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <CopyButton onClick={() => copyAppendixTable(monthlyReport.appendix02Rows)} />
              <IconButton
                iconProps={{ iconName: "Cancel" }}
                ariaLabel="Đóng"
                onClick={() => setAppendixModalOpen(false)}
                styles={{ root: { color: "#64748b" }, rootHovered: { color: "#dc2626", backgroundColor: "#fee2e2" } }}
              />
            </div>
          </div>
          <div style={{ flex: 1, overflow: "hidden", display: "flex", flexDirection: "column", backgroundColor: "#fff", border: "1px solid #e2e8f0", borderRadius: 8, padding: 16 }}>
            {monthlyReport.appendix02Rows.length > 0
              ? renderAppendix02Preview()
              : <EmptyText>Không có dữ liệu Phụ lục 02 trong kỳ.</EmptyText>}
          </div>
        </Modal>

        {/* ══════ Vùng 4 & 5: Phân loại Effort & Nhận định quản trị (Song song) ══════ */}
        <div className={styles.splitGrid}>
          {/* Cột trái: Phân loại Effort */}
          <div className={styles.splitColumn}>
            <div
              className={styles.zoneHeader}
              onClick={() => toggleZone("zone4")}
              style={{ cursor: "pointer", userSelect: "none" }}
            >
              <Icon iconName="DonutChart" className={styles.zoneIcon} />
              <span style={{ flex: 1 }}>Phân loại Effort</span>
              <Icon iconName={collapsedZones.zone4 ? "ChevronDown" : "ChevronUp"} style={{ fontSize: 12, color: "#64748b" }} />
            </div>

            {!collapsedZones.zone4 && (
              <div className={styles.tabbedNarrativeList} style={{ marginTop: 8 }}>
                <CategoryBreakdownTabsWidget size="4-cell" isEmbedded={true} />
              </div>
            )}
          </div>

          {/* Cột phải: Nhận định quản trị */}
          <div className={styles.splitColumn}>
            <div
              id="zone5-header"
              className={styles.zoneHeader}
              onClick={() => toggleZone("zone5")}
              style={{ cursor: "pointer", userSelect: "none" }}
            >
              <Icon iconName="AlertSolid" className={styles.zoneIcon} />
              <span style={{ flex: 1 }}>Nhận định quản trị</span>
              <Icon iconName={collapsedZones.zone5 ? "ChevronDown" : "ChevronUp"} style={{ fontSize: 12, color: "#64748b" }} />
            </div>

            {!collapsedZones.zone5 && (
              <div className={styles.tabbedNarrativeList} style={{ marginTop: 8 }}>
                 <Pivot
                  selectedKey={activeNarrativeTab}
                  onLinkClick={(item) => item?.props.itemKey && setActiveNarrativeTab(item.props.itemKey as any)}
                  linkSize="normal"
                  styles={{
                    root: {
                      borderBottom: "1px solid #edebe9",
                      marginBottom: 12,
                    },
                    link: {
                      color: "#605e5c",
                      selectors: { "&:hover": { color: "#106ebe", backgroundColor: "#eff6fc" } },
                    },
                    linkIsSelected: {
                      color: "#106ebe",
                      selectors: {
                        "&:hover": { color: "#005a9e", backgroundColor: "#eff6fc" },
                        "&::before": { backgroundColor: "#106ebe", height: 2, bottom: -1 },
                      },
                    },
                  }}
                >
                  <PivotItem
                    itemKey="risk"
                    headerText={`Rủi ro (${monthlyReport.riskItems.length})`}
                    itemIcon="Warning"
                  >
                    <div style={{ marginTop: 12 }}>
                      <NarrativeList
                        title="Hiện trạng và rủi ro"
                        iconName="Warning"
                        items={monthlyReport.riskItems}
                        variant="risk"
                        onItemClick={handleNarrativeClick}
                      />
                    </div>
                  </PivotItem>
                  <PivotItem
                    itemKey="plan"
                    headerText={`Kế hoạch (${monthlyReport.nextPlanItems.length})`}
                    itemIcon="Forward"
                  >
                    <div style={{ marginTop: 12 }}>
                      <NarrativeList
                        title="Kế hoạch tiếp theo"
                        iconName="Forward"
                        items={monthlyReport.nextPlanItems}
                        variant="plan"
                        onItemClick={handleNarrativeClick}
                      />
                    </div>
                  </PivotItem>
                  <PivotItem
                    itemKey="recommendation"
                    headerText={`Kiến nghị (${monthlyReport.recommendationItems.length})`}
                    itemIcon="Feedback"
                  >
                    <div style={{ marginTop: 12 }}>
                      <NarrativeList
                        title="Kiến nghị"
                        iconName="Feedback"
                        items={monthlyReport.recommendationItems}
                        variant="recommendation"
                        onItemClick={handleNarrativeClick}
                      />
                    </div>
                  </PivotItem>
                </Pivot>
              </div>
            )}
          </div>
        </div>
      </div>

      {spContext && (
        <EmployeeWorklogPanel
          isOpen={isPanelOpen}
          onClose={() => setIsPanelOpen(false)}
          report={selectedReport}
          context={spContext}
          worklogId={selectedReport ? selectedReport.id : null}
        />
      )}
    </HomeCell>
  );
};
