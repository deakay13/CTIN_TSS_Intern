import * as React from "react";
import { Icon } from "@fluentui/react";
import { InlineAlert } from "@core/ui/InlineAlert";
import ReactApexChart from "react-apexcharts";
import { HomeCell } from "../../ui/HomeCell/HomeCell";
import type { IHomeWidgetProps } from "../../../models/IHomeWidget";
import type {
  IHomeMonthlyDistributionRow,
  IHomeMonthlyReport,
  IHomeNarrativeItem,
} from "../../../models/IHomeDashboard";
import { useHomeDashboard } from "../../../context/HomeDashboardContext";
import styles from "./ManagerReportWidget.module.scss";

const ApexChart = ReactApexChart as unknown as React.ComponentType<{
  options: any;
  series: any;
  type: string;
  height: number;
}>;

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
  const activeLabels = report.statusLabels.filter((label) =>
    report.statusMatrix.some((row) => (row.byStatus[label] || 0) > 0)
  );
  const hiddenCount = report.statusLabels.length - activeLabels.length;

  return (
    <div className={styles.tableScroller}>
      {hiddenCount > 0 && (
        <p style={{ margin: "0 0 8px", fontSize: 12, color: "#64748b", fontStyle: "italic" }}>
          Đã ẩn {hiddenCount} cột không có dữ liệu.
        </p>
      )}
      <table className={styles.dataTable}>
        <thead>
          <tr>
            <th className={styles.firstHeaderCell}>Giai đoạn</th>
            {activeLabels.map((label) => (
              <th key={label}>{label}</th>
            ))}
            <th>Tổng</th>
          </tr>
        </thead>
        <tbody>
          {report.statusMatrix.map((row) => (
            <tr key={row.label}>
              <td className={styles.firstCell}>{row.label}</td>
              {activeLabels.map((label) => {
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
}> = ({ title, iconName, items, variant }) => {
  const itemClassName = `${styles.narrativeItem} ${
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
      {items.length === 0 ? (
        <EmptyText>Không có dữ liệu trong kỳ.</EmptyText>
      ) : (
        <div className={styles.narrativeList}>
          {items.map((item) => (
            <div key={item.id} className={itemClassName}>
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
    Excel
  </button>
);

export const ManagerReportWidget: React.FC<IHomeWidgetProps> = ({ size }) => {
  const {
    loading,
    managerError,
    projectsError,
    monthlyReport,
    managerSummary,
  } = useHomeDashboard();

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

  const personnelRoleRows = React.useMemo(() => {
    const rowMap = new Map<string, {
      name: string;
      owner: number;
      support: number;
      unknown: number;
      total: number;
    }>();

    monthlyReport.appendix02Rows.forEach((row) => {
      const key = row.employeeEmail || row.employeeName;
      if (!rowMap.has(key)) {
        rowMap.set(key, {
          name: row.employeeName || row.employeeEmail || "Không rõ",
          owner: 0,
          support: 0,
          unknown: 0,
          total: 0,
        });
      }

      const item = rowMap.get(key)!;
      if (row.role === "Chủ trì") item.owner += 1;
      else if (row.role === "Hỗ trợ") item.support += 1;
      else item.unknown += 1;
      item.total += 1;
    });

    return Array.from(rowMap.values())
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
      .slice(0, 15);
  }, [monthlyReport.appendix02Rows]);

  const chartBase = React.useMemo(() => ({
    grid: { borderColor: "#e5e7eb" },
    dataLabels: { enabled: false },
    legend: { position: "bottom", horizontalAlign: "center", fontSize: "12px" },
  }), []);

  const personnelRoleChart = React.useMemo(() => ({
    options: {
      ...chartBase,
      chart: { type: "bar", stacked: true, toolbar: { show: false } },
      colors: PERSONNEL_ROLE_SERIES.map((series) => series.color),
      plotOptions: { bar: { horizontal: true, borderRadius: 3, barHeight: "65%" } },
      xaxis: {
        categories: personnelRoleRows.map((row) => row.name),
        labels: {
          style: { fontSize: "12px" },
        },
      },
      yaxis: {
        labels: {
          style: { fontSize: "12px", fontWeight: 600 },
          maxWidth: 160,
        },
      },
      tooltip: { y: { formatter: (value: number) => `${formatNumber(value)} dự án` } },
    },
    series: PERSONNEL_ROLE_SERIES.map((series) => ({
      name: series.label,
      data: personnelRoleRows.map((row) => row[series.key]),
    })),
  }), [chartBase, personnelRoleRows]);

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

  const buChart = React.useMemo(() => ({
    options: {
      chart: { type: "donut", toolbar: { show: false } },
      labels: monthlyReport.buDistribution.map((row) => row.label),
      colors: CHART_COLORS,
      legend: { position: "bottom", fontSize: "12px" },
      dataLabels: { enabled: true, formatter: (value: number) => `${value.toFixed(0)}%` },
      tooltip: { y: { formatter: (value: number) => `${formatNumber(value)} dự án` } },
    },
    series: monthlyReport.buDistribution.map((row) => row.total),
  }), [monthlyReport.buDistribution]);

  return (
    <HomeCell
      title="Báo cáo tháng"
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

        {/* ══════ Vùng 2: Management Actions ══════ */}
        <div
          className={styles.zoneHeader}
          onClick={() => toggleZone("zone2")}
          style={{ cursor: "pointer", userSelect: "none" }}
        >
          <Icon iconName="AlertSolid" className={styles.zoneIcon} />
          <span style={{ flex: 1 }}>Nhận định quản trị</span>
          <Icon iconName={collapsedZones.zone2 ? "ChevronDown" : "ChevronUp"} style={{ fontSize: 12, color: "#64748b" }} />
        </div>

        {!collapsedZones.zone2 && (
          <div className={styles.narrativeGrid}>
            <NarrativeList title="Hiện trạng và rủi ro" iconName="Warning" items={monthlyReport.riskItems} variant="risk" />
            <NarrativeList title="Kế hoạch tiếp theo" iconName="Forward" items={monthlyReport.nextPlanItems} variant="plan" />
            <NarrativeList title="Kiến nghị" iconName="Feedback" items={monthlyReport.recommendationItems} variant="recommendation" />
          </div>
        )}

        {/* ══════ Vùng 3: Workload & Productivity ══════ */}
        <div
          className={styles.zoneHeader}
          onClick={() => toggleZone("zone3")}
          style={{ cursor: "pointer", userSelect: "none" }}
        >
          <Icon iconName="BarChartHorizontal" className={styles.zoneIcon} />
          <span style={{ flex: 1 }}>Phân bổ nhân sự theo vai trò</span>
          <Icon iconName={collapsedZones.zone3 ? "ChevronDown" : "ChevronUp"} style={{ fontSize: 12, color: "#64748b" }} />
        </div>

        {!collapsedZones.zone3 && (
          <Section title="Nhân sự chủ trì / hỗ trợ" meta={monthlyReport.periodLabel}>
            {personnelRoleRows.length > 0 ? (
              <ApexChart
                options={personnelRoleChart.options as any}
                series={personnelRoleChart.series}
                type="bar"
                height={Math.max(280, personnelRoleRows.length * 36)}
              />
            ) : <EmptyText>Không có dữ liệu nhân sự trong kỳ.</EmptyText>}
          </Section>
        )}

        {/* ══════ Vùng 4: Project Portfolio ══════ */}
        <div
          className={styles.zoneHeader}
          onClick={() => toggleZone("zone4")}
          style={{ cursor: "pointer", userSelect: "none" }}
        >
          <Icon iconName="ProjectCollection" className={styles.zoneIcon} />
          <span style={{ flex: 1 }}>Tổng quan dự án</span>
          <Icon iconName={collapsedZones.zone4 ? "ChevronDown" : "ChevronUp"} style={{ fontSize: 12, color: "#64748b" }} />
        </div>

        {!collapsedZones.zone4 && (
          <>
            <div className={styles.pairGrid}>
              <Section title="Trạng thái theo giai đoạn">
                {monthlyReport.statusMatrix.length > 0 ? (
                  <ApexChart
                    options={statusChart.options as any}
                    series={statusChart.series}
                    type="bar"
                    height={340}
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

            <div className={styles.pairGrid}>
              <Section title="Phân bổ theo BU">
                {monthlyReport.buDistribution.length > 0 ? (
                  <ApexChart
                    options={buChart.options as any}
                    series={buChart.series}
                    type="donut"
                    height={320}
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

        {/* ══════ Vùng 5: Appendix ══════ */}
        <div
          className={styles.zoneHeader}
          onClick={() => toggleZone("zone5")}
          style={{ cursor: "pointer", userSelect: "none" }}
        >
          <Icon iconName="TableComputed" className={styles.zoneIcon} />
          <span style={{ flex: 1 }}>Phụ lục dữ liệu</span>
          <Icon iconName={collapsedZones.zone5 ? "ChevronDown" : "ChevronUp"} style={{ fontSize: 12, color: "#64748b" }} />
        </div>

        {!collapsedZones.zone5 && (
          <Section
            title="Phụ lục 02 - nhân sự theo dự án"
            actions={<CopyButton onClick={() => copyAppendixTable(monthlyReport.appendix02Rows)} />}
          >
            {monthlyReport.appendix02Rows.length > 0
              ? renderAppendix02Preview()
              : <EmptyText>Không có dữ liệu Phụ lục 02 trong kỳ.</EmptyText>}
          </Section>
        )}
      </div>
    </HomeCell>
  );
};
