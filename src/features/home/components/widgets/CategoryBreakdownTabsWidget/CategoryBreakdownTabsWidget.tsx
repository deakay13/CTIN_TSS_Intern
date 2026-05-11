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

export const CategoryBreakdownTabsWidget: React.FC<IHomeWidgetProps> = ({ size }) => {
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
      const formattedLabels = technologyDataset.metrics.map((text) => {
        if (!text) return "";
        if (text === "SharePoint Framework") return ["SharePoint", "Framework"];
        if (text === "React / TypeScript") return ["React /", "TypeScript"];
        if (text.length > 14 && text.includes(" ")) {
          const parts = text.split(" ");
          const mid = Math.ceil(parts.length / 2);
          return [parts.slice(0, mid).join(" "), parts.slice(mid).join(" ")];
        }
        return text;
      });

      return {
        type: "radar" as const,
        height: 400,
        options: {
          chart: {
            type: "radar",
            toolbar: { show: false },
            parentHeightOffset: 0,
            offsetY: -20,
          },
          grid: {
            padding: {
              top: -20,
              bottom: -20,
              left: 30,
              right: 30,
            },
          },
          labels: formattedLabels,
          stroke: { width: 2 },
          fill: { opacity: 0.2 },
          markers: { size: 4 },
          yaxis: {
            show: false,
            min: 0,
            max: 7,
          },
          legend: {
            offsetY: -30,
            fontSize: "13px",
            markers: {
              width: 16,
              height: 16,
              offsetX: -2,
            },
            itemMargin: {
              horizontal: 10,
              vertical: 5,
            },
          },
          xaxis: {
            categories: formattedLabels,
            labels: {
              style: {
                colors: technologyDataset.metrics.map(() => "#000000"),
                fontSize: "13px",
                fontWeight: 600,
              },
              formatter: (_value: string, index: number) => {
                if (!technologyDataset.metrics[index]) {
                  return _value;
                }

                const text = technologyDataset.metrics[index];
                return text.length > 15 ? `${text.substring(0, 15)}...` : text;
              },
            },
          },
          tooltip: {
            custom: (props: any): string => {
              const { series, seriesIndex, dataPointIndex, w } = props;
              const rawCategoryName = w.globals.labels[dataPointIndex];
              const categoryName = Array.isArray(rawCategoryName) ? rawCategoryName.join(" ") : rawCategoryName;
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
                chart: {
                  height: 380,
                  offsetY: -15,
                },
                grid: {
                  padding: {
                    left: 20,
                    right: 20,
                  },
                },
                xaxis: {
                  labels: {
                    style: {
                      fontSize: "11px",
                      fontWeight: 600,
                    },
                    formatter: (_value: string, index: number) => {
                      if (!technologyDataset.metrics[index]) {
                        return _value;
                      }

                      const text = technologyDataset.metrics[index];
                      return text.length > 12 ? `${text.substring(0, 12)}...` : text;
                    },
                  },
                },
                legend: {
                  fontSize: "12px",
                  offsetY: -10,
                  markers: {
                    width: 12,
                    height: 12,
                    offsetX: -2,
                  },
                  itemMargin: {
                    horizontal: 5,
                    vertical: 2,
                  },
                },
              },
            },
          ],
        },
        series: technologyDataset.series,
      };
    }

    if (selectedTab === "phase") {
      return {
        type: "pie" as const,
        height: 500,
        options: {
          chart: {
            type: "pie",
            toolbar: { show: false },
          },
          labels: phaseDataset.map((item) => item.title),
          colors: PHASE_COLORS,
          stroke: {
            colors: ["#ffffff"],
            width: 2,
          },
          legend: {
            position: "bottom" as const,
            fontSize: "12px",
            markers: {
              width: 12,
              height: 12,
              radius: 2,
            },
            itemMargin: {
              horizontal: 10,
              vertical: 5,
            },
          },
          dataLabels: {
            enabled: true,
            formatter: (_value: number, opts: any) =>
              `${phaseDataset[opts.seriesIndex]?.worklogCount ?? 0}`,
          },
          tooltip: {
            custom: (props: any): string => {
              const { seriesIndex } = props;
              const item = phaseDataset[seriesIndex];
              if (!item) {
                return "";
              }

              const color = PHASE_COLORS[seriesIndex % PHASE_COLORS.length];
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
                      <span class="${styles.dot}" style="background-color: ${color};"></span>
                      <span class="${styles.label}">Số worklog</span>
                      <span class="${styles.value}"><b>${item.worklogCount}</b> (${percentage}%)</span>
                    </div>
                  </div>
                </div>
              `;
            },
          },
          states: {
            hover: {
              filter: {
                type: "darken",
                value: 0.08,
              },
            },
          },
        },
        series: phaseDataset.map((item) => item.worklogCount),
      };
    }

    return {
      type: "bar" as const,
      height: 250,
      options: {
        chart: { type: "bar", toolbar: { show: false } },
        plotOptions: {
          bar: { horizontal: true, borderRadius: 4, dataLabels: { position: "top" } },
        },
        dataLabels: {
          enabled: true,
          textAnchor: "end",
          offsetX: -5,
          style: { fontSize: "12px", colors: ["#fff"] },
          formatter: (value: number) => `${Math.round(value)}`,
        },
        xaxis: {
          categories: statusDataset.map((item) => item.title),
          labels: {
            formatter: (value: string) => `${value}`,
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

  return (
    <HomeCell
      title="Phân loại Effort kỳ báo cáo"
      iconName="DonutChart"
      size={size}
      isLoading={loading}
      errorMessage={categoryBreakdownError}
    >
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
    </HomeCell>
  );
};
