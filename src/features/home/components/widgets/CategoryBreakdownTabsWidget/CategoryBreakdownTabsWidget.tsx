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

const CHART_COLORS = [
  "#2563eb",
  "#f97316",
  "#16a34a",
  "#7c3aed",
  "#dc2626",
  "#0891b2",
  "#ca8a04",
  "#4f46e5",
  "#ec4899",
  "#10b981",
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
    list.sort((a, b) => b.worklogCount - a.worklogCount || a.title.localeCompare(b.title));
    return list;
  }, [selectedStatusGroup]);


  const hasData = React.useMemo(() => {
    if (selectedTab === "technology") {
      return technologyDataset.metrics.length > 0;
    }

    if (selectedTab === "phase") {
      return (selectedPhaseGroup?.items.length ?? 0) > 0;
    }

    return (selectedStatusGroup?.items.length ?? 0) > 0;
  }, [selectedPhaseGroup, selectedTab, selectedStatusGroup, technologyDataset]);

  const chartData = React.useMemo(() => {
    if (selectedTab === "technology") {
      const metricTotals = technologyDataset.metrics.map((metric, idx) => ({
        label: metric,
        total: technologyDataset.series.reduce((sum, s) => sum + (s.data[idx] || 0), 0),
        index: idx,
      }));

      const topItems = metricTotals
        .sort((a, b) => b.total - a.total);

      const labels = topItems.map((item) => {
        const text = item.label;
        return text.length > 30 ? `${text.substring(0, 30)}...` : text;
      });

      const series = topItems.map((item) => item.total);

      return {
        type: "donut" as const,
        height: 320,
        options: {
          chart: { type: "donut", toolbar: { show: false } },
          colors: CHART_COLORS,
          labels,
          legend: {
            position: "bottom" as const,
            fontSize: "12px",
            markers: { width: 12, height: 12, radius: 2 },
          },
          dataLabels: { enabled: true, formatter: (value: number) => `${value.toFixed(0)}%` },
          tooltip: {
            y: {
              formatter: (value: number): string => `${Math.round(value)} worklog`,
            },
          },
        },
        series,
      };
    }

    if (selectedTab === "phase") {
      const labels = phaseDataset.map((item) => {
        const text = item.title;
        return text.length > 30 ? `${text.substring(0, 30)}...` : text;
      });

      const series = phaseDataset.map((item) => item.worklogCount);

      return {
        type: "donut" as const,
        height: 320,
        options: {
          chart: { type: "donut", toolbar: { show: false } },
          colors: CHART_COLORS,
          labels,
          legend: {
            position: "bottom" as const,
            fontSize: "12px",
            markers: { width: 12, height: 12, radius: 2 },
          },
          dataLabels: { enabled: true, formatter: (value: number) => `${value.toFixed(0)}%` },
          tooltip: {
            y: {
              formatter: (value: number): string => `${Math.round(value)} worklog`,
            },
          },
        },
        series,
      };
    }

    const labels = statusDataset.map((item) => {
      const text = item.title;
      return text.length > 30 ? `${text.substring(0, 30)}...` : text;
    });

    const series = statusDataset.map((item) => item.worklogCount);

    return {
      type: "donut" as const,
      height: 320,
      options: {
        chart: { type: "donut", toolbar: { show: false } },
        colors: CHART_COLORS,
        labels,
        legend: {
          position: "bottom" as const,
          fontSize: "12px",
          markers: { width: 12, height: 12, radius: 2 },
        },
        dataLabels: { enabled: true, formatter: (value: number) => `${value.toFixed(0)}%` },
        tooltip: {
          y: {
            formatter: (value: number): string => `${Math.round(value)} mục`,
          },
        },
      },
      series,
    };
  }, [phaseDataset, selectedTab, statusDataset, technologyDataset]);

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
