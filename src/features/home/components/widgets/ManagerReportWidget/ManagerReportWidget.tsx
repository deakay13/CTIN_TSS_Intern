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
  children: React.ReactNode;
}> = ({ title, meta, children }) => (
  <section className={styles.section}>
    <div className={styles.sectionHeader}>
      <h3 className={styles.sectionTitle}>{title}</h3>
      {meta ? <span className={styles.sectionMeta}>{meta}</span> : null}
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

const renderStatusTable = (report: IHomeMonthlyReport): React.ReactElement => (
  <div className={styles.tableScroller}>
    <table className={styles.dataTable}>
      <thead>
        <tr>
          <th className={styles.firstHeaderCell}>Giai đoạn</th>
          {report.statusLabels.map((label) => (
            <th key={label}>{label}</th>
          ))}
          <th>Tổng</th>
        </tr>
      </thead>
      <tbody>
        {report.statusMatrix.map((row) => (
          <tr key={row.label}>
            <td className={styles.firstCell}>{row.label}</td>
            {report.statusLabels.map((label) => (
              <td key={label}>{formatNumber(row.byStatus[label] || 0)}</td>
            ))}
            <td className={styles.strongCell}>{formatNumber(row.total)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const renderDistributionTable = (
  title: string,
  rows: IHomeMonthlyDistributionRow[],
  milestoneLabels: string[],
): React.ReactElement => (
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
            {milestoneLabels.map((label) => (
              <td key={label}>{formatNumber(row.byMilestone[label] || 0)}</td>
            ))}
            <td className={styles.strongCell}>{formatNumber(row.total)}</td>
            <td>{row.sharePercent}%</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);



const NarrativeList: React.FC<{
  title: string;
  iconName: string;
  items: IHomeNarrativeItem[];
}> = ({ title, iconName, items }) => (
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
          <div key={item.id} className={styles.narrativeItem}>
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

export const ManagerReportWidget: React.FC<IHomeWidgetProps> = ({ size }) => {
  const {
    loading,
    managerError,
    projectsError,
    monthlyReport,
  } = useHomeDashboard();

  const [showAllAppendix02, setShowAllAppendix02] = React.useState(false);
  const [onlyShowUnknownRole, setOnlyShowUnknownRole] = React.useState(false);

  const hasReportData =
    monthlyReport.totalProjects > 0 ||
    monthlyReport.appendix02Rows.length > 0 ||
    monthlyReport.riskItems.length > 0 ||
    monthlyReport.nextPlanItems.length > 0 ||
    monthlyReport.recommendationItems.length > 0;

  const renderAppendix02Preview = (): React.ReactElement => {
    const filteredRows = onlyShowUnknownRole
      ? monthlyReport.appendix02Rows.filter((r) => r.role === "Không xác định")
      : monthlyReport.appendix02Rows;

    const displayedRows = showAllAppendix02 || onlyShowUnknownRole
      ? filteredRows
      : filteredRows.slice(0, 12);

    const hasUnknownRole = monthlyReport.appendix02Rows.some((r) => r.role === "Không xác định");
    const unknownCount = monthlyReport.appendix02Rows.filter((r) => r.role === "Không xác định").length;

    return (
      <div>
        {hasUnknownRole && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12, padding: "8px 12px", backgroundColor: "#fef2f2", borderRadius: 6, border: "1px solid #fee2e2" }}>
            <input
              type="checkbox"
              id="chkOnlyShowUnknown"
              checked={onlyShowUnknownRole}
              onChange={(e) => setOnlyShowUnknownRole(e.target.checked)}
              style={{ width: 16, height: 16, cursor: "pointer" }}
            />
            <label
              htmlFor="chkOnlyShowUnknown"
              style={{ fontSize: 13, fontWeight: 600, color: "#991b1b", cursor: "pointer" }}
            >
              Chỉ hiện nhân sự Chưa xác định vai trò (Phát hiện {unknownCount} trường hợp lệch danh sách thành viên dự án)
            </label>
          </div>
        )}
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
                  {WORK_PACKAGE_COLUMNS.map((key) => (
                    <td key={key} title={formatEffort(row.efforts[key])}>
                      {row.scopes[key]}
                    </td>
                  ))}
                  <td className={styles.strongCell}>{formatEffort(row.totalEffort)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filteredRows.length > 12 && !onlyShowUnknownRole && (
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
                : `Xem tất cả ${filteredRows.length} dòng`}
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
      .slice(0, 30);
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
      plotOptions: { bar: { borderRadius: 3, columnWidth: "52%" } },
      xaxis: {
        categories: personnelRoleRows.map((row) => row.name),
        labels: {
          rotate: -90,
          hideOverlappingLabels: false,
          style: { fontSize: "11px", colors: "#334155" },
          trim: true,
        },
      },
      yaxis: { min: 0, labels: { formatter: (value: number) => `${Math.round(value)}` } },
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

        <div className={styles.reportHeader}>
          <div>
            <div className={styles.headerLabel}>Kỳ báo cáo</div>
            <div className={styles.headerTitle}>{monthlyReport.periodLabel || "Hiện tại"}</div>
          </div>
          <div className={styles.scopeLabel}>{monthlyReport.scopeLabel || "Quản lý"}</div>
        </div>

        <div className={styles.kpiGrid}>
          <KpiCard label="Tổng dự án" value={formatNumber(monthlyReport.totalProjects)} iconName="ProjectCollection" />
          <KpiCard label="Có worklog" value={formatNumber(monthlyReport.projectsWithWorklogs)} iconName="TaskLogo" />
          <KpiCard label="Nhân sự" value={formatNumber(monthlyReport.participantCount)} iconName="People" />
          <KpiCard label="Worklog" value={formatNumber(monthlyReport.totalWorklogs)} subLabel={formatEffort(monthlyReport.totalEffort)} iconName="Clock" />
        </div>

        <div className={styles.chartGrid}>
          <Section title="Phân bổ nhân sự" meta={monthlyReport.periodLabel}>
            {personnelRoleRows.length > 0 ? (
              <div style={{ overflowX: "auto", width: "100%" }}>
                <div style={{ minWidth: personnelRoleRows.length > 15 ? personnelRoleRows.length * 40 : "100%" }}>
                  <ApexChart
                    options={personnelRoleChart.options as any}
                    series={personnelRoleChart.series}
                    type="bar"
                    height={340}
                  />
                </div>
              </div>
            ) : <EmptyText>Không có dữ liệu nhân sự trong kỳ.</EmptyText>}
          </Section>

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
        </div>

        <Section title="Bảng trạng thái dự án">
          {monthlyReport.statusMatrix.length > 0
            ? renderStatusTable(monthlyReport)
            : <EmptyText>Không có dữ liệu dự án trong kỳ.</EmptyText>}
        </Section>

        <Section title="Bảng phân bổ theo BU">
          {monthlyReport.buDistribution.length > 0
            ? renderDistributionTable("BU", monthlyReport.buDistribution, monthlyReport.milestoneLabels)
            : <EmptyText>Không có dữ liệu BU trong kỳ.</EmptyText>}
        </Section>

        <Section title="Phụ lục 02 - nhân sự theo dự án">
          {monthlyReport.appendix02Rows.length > 0
            ? renderAppendix02Preview()
            : <EmptyText>Không có dữ liệu Phụ lục 02 trong kỳ.</EmptyText>}
        </Section>

        <div className={styles.narrativeGrid}>
          <NarrativeList title="Hiện trạng và rủi ro" iconName="Warning" items={monthlyReport.riskItems} />
          <NarrativeList title="Kế hoạch tiếp theo" iconName="Forward" items={monthlyReport.nextPlanItems} />
          <NarrativeList title="Kiến nghị" iconName="Feedback" items={monthlyReport.recommendationItems} />
        </div>
      </div>
    </HomeCell>
  );
};
