import * as React from "react";
import styles from "./CategoryBreakdownTabsWidget.module.scss";
import { HomeCell } from "../../ui/HomeCell/HomeCell";
import type { IHomeWidgetProps } from "../../../models/IHomeWidget";
import { useHomeDashboard } from "../../../context/HomeDashboardContext";
import ReactApexChart from "react-apexcharts";
import { Pivot, PivotItem, Icon } from "@fluentui/react";
import type {
  HomeBreakdownActivityType,
  IHomeCategoryBreakdownGroup,
  IHomeCategoryBreakdownItem,
  IHomeTechnologyRadarData,
} from "../../../models/IHomeDashboard";

type TabKey = "technology" | "phase" | "status";

const EMPTY_TECHNOLOGY_DATA: IHomeTechnologyRadarData = {
  metrics: [],
  series: [],
};

const PHASE_COLORS = [
  "#106ebe",
  "#038387",
  "#ca5010",
  "#498205",
  "#d13438",
  "#005a9e",
];

export const CategoryBreakdownTabsWidget: React.FC<IHomeWidgetProps & { isEmbedded?: boolean }> = ({ size, isEmbedded }) => {
  const { loading, categoryBreakdownError, categoryBreakdown, weeklyReportsScopeLabel } = useHomeDashboard();
  const [selectedTab, setSelectedTab] = React.useState<TabKey>("technology");
  const [selectedPhaseCategory, setSelectedPhaseCategory] =
    React.useState<HomeBreakdownActivityType>("Project");
  const didAutoPickPhaseCategoryRef = React.useRef(false);

  const [selectedStatusCategory, setSelectedStatusCategory] =
    React.useState<HomeBreakdownActivityType>("Project");
  const didAutoPickStatusCategoryRef = React.useRef(false);

  const technologyDataset = categoryBreakdown?.technology ?? EMPTY_TECHNOLOGY_DATA;
  const phaseGroups = categoryBreakdown?.phase ?? [];
  const statusGroups = categoryBreakdown?.status ?? [];

  React.useEffect(() => {
    if (didAutoPickPhaseCategoryRef.current) {
      return;
    }

    const firstGroupWithData = phaseGroups.find((group) => group.totalCount > 0);
    if (!firstGroupWithData) {
      return;
    }

    didAutoPickPhaseCategoryRef.current = true;
    setSelectedPhaseCategory(firstGroupWithData.key);
  }, [phaseGroups]);

  React.useEffect(() => {
    if (didAutoPickStatusCategoryRef.current) {
      return;
    }

    const firstGroupWithData = statusGroups.find((group) => group.totalCount > 0);
    if (!firstGroupWithData) {
      return;
    }

    didAutoPickStatusCategoryRef.current = true;
    setSelectedStatusCategory(firstGroupWithData.key);
  }, [statusGroups]);

  const selectedPhaseGroup = React.useMemo<IHomeCategoryBreakdownGroup | undefined>(() => {
    return phaseGroups.find((group) => group.key === selectedPhaseCategory) ?? phaseGroups[0];
  }, [phaseGroups, selectedPhaseCategory]);

  const selectedStatusGroup = React.useMemo<IHomeCategoryBreakdownGroup | undefined>(() => {
    return statusGroups.find((group) => group.key === selectedStatusCategory) ?? statusGroups[0];
  }, [statusGroups, selectedStatusCategory]);

  const phaseDataset = React.useMemo<IHomeCategoryBreakdownItem[]>(() => {
    const list = [...(selectedPhaseGroup?.items ?? [])];
    list.sort((a, b) => b.worklogCount - a.worklogCount || a.title.localeCompare(b.title));
    return list;
  }, [selectedPhaseGroup]);

  const statusDataset = React.useMemo(() => {
    const list = [...(selectedStatusGroup?.items ?? [])];
    list.sort((a, b) => b.worklogCount - a.worklogCount);
    return list.slice(0, 5);
  }, [selectedStatusGroup]);


  const hasData = React.useMemo(() => {
    if (selectedTab === "technology") {
      return technologyDataset.metrics.length > 0;
    }

    if (selectedTab === "phase") {
      return (selectedPhaseGroup?.totalCount ?? 0) > 0;
    }

    return (selectedStatusGroup?.totalCount ?? 0) > 0;
  }, [selectedPhaseGroup, selectedTab, selectedStatusGroup, technologyDataset]);

  const chartData = React.useMemo(() => {
    if (selectedTab === "technology") {
      // Aggregate & rank technologies by total worklog count across all series
      const metricTotals = technologyDataset.metrics.map((metric, idx) => ({
        label: metric,
        total: technologyDataset.series.reduce((sum, s) => sum + (s.data[idx] || 0), 0),
        index: idx,
      }));

      // Sort descending, take top 10, reverse so highest appears at top of horizontal bar
      const topItems = metricTotals
        .filter((item) => item.total > 0)
        .sort((a, b) => b.total - a.total)
        .slice(0, 10)
        .reverse();

      const categories = topItems.map((item) => {
        const text = item.label;
        return text.length > 30 ? `${text.substring(0, 30)}...` : text;
      });

      const filteredSeries = technologyDataset.series.map((s) => ({
        name: s.name,
        data: topItems.map((item) => s.data[item.index] || 0),
      }));

      const chartHeight = Math.max(120, topItems.length * 45 + 60);

      return {
        type: "bar" as const,
        height: chartHeight,
        options: {
          chart: { type: "bar", stacked: true, toolbar: { show: false } },
          plotOptions: {
            bar: { horizontal: true, borderRadius: 4, barHeight: "55%" },
          },
          colors: ["#2563eb", "#f97316", "#16a34a", "#7c3aed", "#dc2626", "#0891b2"],
          xaxis: {
            categories,
            labels: {
              formatter: (value: number): string => `${Math.round(value)}`,
            },
          },
          yaxis: {
            labels: {
              style: { fontSize: "12px", fontWeight: 600 },
              maxWidth: 200,
            },
          },
          dataLabels: { enabled: false },
          legend: {
            position: "bottom" as const,
            fontSize: "12px",
            markers: { width: 12, height: 12, radius: 2 },
            itemMargin: { horizontal: 10, vertical: 5 },
          },
          tooltip: {
            custom: (props: any): string => {
              const { series, seriesIndex, dataPointIndex, w } = props;
              const categoryName = w.globals.labels[dataPointIndex];
              const value = series[seriesIndex][dataPointIndex];
              const seriesName = w.config.series[seriesIndex].name;

              if (!value) {
                return "";
              }

              return `
                <div class="${styles.customTooltip}">
                  <div class="${styles.tooltipHeader}">
                    ${categoryName}
                  </div>
                  <div class="${styles.tooltipBody}">
                    <div class="${styles.tooltipRow}">
                      <span class="${styles.dot}"></span>
                      <span class="${styles.label}">${seriesName}</span>
                      <span class="${styles.value}"><b>${value}</b> worklog</span>
                    </div>
                  </div>
                </div>
              `;
            },
          },
          responsive: [
            {
              breakpoint: 768,
              options: {
                yaxis: {
                  labels: {
                    style: { fontSize: "11px" },
                    maxWidth: 140,
                  },
                },
              },
            },
          ],
        },
        series: filteredSeries,
      };
    }

    if (selectedTab === "phase") {
      const categories = phaseDataset.map((item) => {
        const text = item.title;
        return text.length > 30 ? `${text.substring(0, 30)}...` : text;
      });
      const chartHeight = Math.max(120, phaseDataset.length * 45 + 60);

      return {
        type: "bar" as const,
        height: chartHeight,
        options: {
          chart: { type: "bar", toolbar: { show: false } },
          plotOptions: {
            bar: { horizontal: true, borderRadius: 4, barHeight: "55%", dataLabels: { position: "top" } },
          },
          colors: ["#106ebe"],
          dataLabels: {
            enabled: true,
            textAnchor: "end",
            offsetX: -5,
            style: { fontSize: "12px", colors: ["#fff"] },
            formatter: (value: number): string => `${Math.round(value)}`,
          },
          xaxis: {
            categories,
            labels: { formatter: (value: number): string => `${Math.round(value)}` },
          },
          yaxis: {
            labels: {
              style: { fontSize: "12px", fontWeight: 600 },
              maxWidth: 200,
            },
          },
          tooltip: {
            custom: (props: any): string => {
              const { dataPointIndex } = props;
              const item = phaseDataset[dataPointIndex];
              if (!item) return "";
              
              const totalCount = selectedPhaseGroup?.totalCount ?? 0;
              const percentage = totalCount
                ? ((item.worklogCount / totalCount) * 100).toFixed(1)
                : "0.0";

              return `
                <div class="${styles.customTooltip}">
                  <div class="${styles.tooltipHeader}">
                    ${item.title}
                  </div>
                  <div class="${styles.tooltipBody}">
                    <div class="${styles.tooltipRow}">
                      <span class="${styles.dot}"></span>
                      <span class="${styles.label}">Số worklog</span>
                      <span class="${styles.value}"><b>${item.worklogCount}</b> (${percentage}%)</span>
                    </div>
                  </div>
                </div>
              `;
            },
          },
        },
        series: [{ name: "Số worklog", data: phaseDataset.map((item) => item.worklogCount) }],
      };
    }

    const chartHeight = Math.max(120, statusDataset.length * 45 + 60);

    return {
      type: "bar" as const,
      height: chartHeight,
      options: {
        chart: { type: "bar", toolbar: { show: false } },
        plotOptions: {
          bar: { horizontal: true, borderRadius: 4, barHeight: "55%", dataLabels: { position: "top" } },
        },
        dataLabels: {
          enabled: true,
          textAnchor: "end",
          offsetX: -5,
          style: { fontSize: "12px", colors: ["#fff"] },
          formatter: (value: number): string => `${Math.round(value)}`,
        },
        xaxis: {
          categories: statusDataset.map((item) => item.title),
          labels: {
            formatter: (value: string): string => `${value}`,
          },
        },
        yaxis: {
          labels: {
            style: {
              fontSize: "14px",
              fontWeight: 600,
            },
          },
        },
        tooltip: {
          custom: (props: any): string => {
            const { dataPointIndex } = props;
            const item = statusDataset[dataPointIndex];
            if (!item) {
              return "";
            }

            return `
              <div class="${styles.customTooltip}">
                <div class="${styles.tooltipHeader}">
                  ${item.title}
                </div>
                <div class="${styles.tooltipBody}">
                  <div class="${styles.tooltipRow}">
                    <span class="${styles.dot}"></span>
                    <span class="${styles.label}">Số lượng</span>
                    <span class="${styles.value}"><b>${item.worklogCount}</b> mục</span>
                  </div>
                </div>
              </div>
            `;
          },
        },
        states: {
          hover: {
            filter: { type: "darken", value: 0.2 },
          },
        },
        colors: ["#106ebe"],
      },
      series: [{ name: "Số lượng", data: statusDataset.map((item) => item.worklogCount) }],
    };
  }, [phaseDataset, selectedPhaseGroup, selectedTab, statusDataset, technologyDataset]);

  const chartKey =
    selectedTab === "phase"
      ? `${selectedTab}-${selectedPhaseCategory}`
      : selectedTab === "status"
        ? `${selectedTab}-${selectedStatusCategory}`
        : selectedTab;

  const emptyStateText =
    selectedTab === "phase" && selectedPhaseGroup
      ? `Không có dữ liệu giai đoạn cho nhóm ${selectedPhaseGroup.label.toLowerCase()} trong kỳ (phạm vi: ${weeklyReportsScopeLabel || "cá nhân"}).`
      : selectedTab === "status" && selectedStatusGroup
        ? `Không có dữ liệu kết quả dự án cho nhóm ${selectedStatusGroup.label.toLowerCase()} trong kỳ (phạm vi: ${weeklyReportsScopeLabel || "cá nhân"}).`
        : `Không có dữ liệu phát sinh trong kỳ (phạm vi: ${weeklyReportsScopeLabel || "cá nhân"}).`;

  const content = (
    <div className={styles.container}>
      <Pivot
        selectedKey={selectedTab}
        onLinkClick={(item) => item?.props.itemKey && setSelectedTab(item.props.itemKey as TabKey)}
        linkSize="large"
        styles={{
          root: {
            marginBottom: 16,
            borderBottom: "1px solid #edebe9",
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
        <PivotItem headerText="Công nghệ" itemKey="technology" />
        <PivotItem headerText="Giai đoạn" itemKey="phase" />
        <PivotItem headerText="Kết quả dự án" itemKey="status" />
      </Pivot>

      {selectedTab === "phase" && phaseGroups.length > 0 ? (
        <>
          <Pivot
            selectedKey={selectedPhaseCategory}
            onLinkClick={(item) =>
              item?.props.itemKey &&
              setSelectedPhaseCategory(item.props.itemKey as HomeBreakdownActivityType)
            }
            linkSize="normal"
            styles={{
              root: {
                marginBottom: 16,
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
            {phaseGroups.map((group) => (
              <PivotItem key={group.key} headerText={group.label} itemKey={group.key} />
            ))}
          </Pivot>
        </>
      ) : null}

      {selectedTab === "status" && statusGroups.length > 0 ? (
        <Pivot
          selectedKey={selectedStatusCategory}
          onLinkClick={(item) =>
            item?.props.itemKey &&
            setSelectedStatusCategory(item.props.itemKey as HomeBreakdownActivityType)
          }
          linkSize="normal"
          styles={{
            root: {
              marginBottom: 16,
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
          {statusGroups.map((group) => (
            <PivotItem key={group.key} headerText={group.label} itemKey={group.key} />
          ))}
        </Pivot>
      ) : null}

      {hasData ? (
        <div className={styles.chartContainer}>
          {/* @ts-ignore */}
          <ReactApexChart
            key={chartKey}
            options={chartData.options as any}
            series={chartData.series}
            type={chartData.type}
            height={chartData.height}
          />
        </div>
      ) : (
        <div className={styles.emptyState}>
          <Icon iconName="Inbox" className={styles.emptyStateIcon} />
          <p className={styles.emptyStateText}>{emptyStateText}</p>
        </div>
      )}
    </div>
  );

  if (isEmbedded) {
    return content;
  }

  return (
    <HomeCell
      title="Phân loại Effort kỳ báo cáo"
      iconName="DonutChart"
      size={size}
      isLoading={loading}
      errorMessage={categoryBreakdownError}
    >
      {content}
    </HomeCell>
  );
};
