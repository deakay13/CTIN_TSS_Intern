import * as React from "react";
import styles from "./CategoryBreakdownTabsWidget.module.scss";
import { HomeCell } from "../HomeCell/HomeCell";
import type { IHomeWidgetProps } from "../../../models/IHomeWidget";
import { useHomeDashboard } from "../../HomeDashboardContext";
import ReactApexChart from "react-apexcharts";
import { Pivot, PivotItem, Icon } from "@fluentui/react";
import type { IHomeCategoryBreakdownItem } from "../../../models/IHomeDashboard";

type TabKey = "technology" | "phase" | "status";

export const CategoryBreakdownTabsWidget: React.FC<IHomeWidgetProps> = ({ size }) => {
  const { loading, categoryBreakdownError, categoryBreakdown, weeklyReportsScopeLabel } = useHomeDashboard();
  const [selectedTab, setSelectedTab] = React.useState<TabKey>("technology");

  const fullDataset: IHomeCategoryBreakdownItem[] = React.useMemo(() => {
    if (!categoryBreakdown) return [];
    return categoryBreakdown[selectedTab] || [];
  }, [categoryBreakdown, selectedTab]);

  const dataset = React.useMemo(() => {
    const list = [...fullDataset];
    list.sort((a, b) => b.effort - a.effort);
    return list.slice(0, 5);
  }, [fullDataset]);

  const totalEffort = React.useMemo(() => {
    return fullDataset.reduce((sum, item) => sum + item.effort, 0);
  }, [fullDataset]);

  const totalItemCount = React.useMemo(() => {
    return fullDataset.length;
  }, [fullDataset]);

  const chartData = {
    options: {
      chart: { type: "bar", toolbar: { show: false } },
      plotOptions: {
        bar: { horizontal: true, borderRadius: 4, dataLabels: { position: 'top' } }
      },
      dataLabels: {
        enabled: true,
        textAnchor: 'end',
        offsetX: -5,
        style: { fontSize: '12px', colors: ['#fff'] },
        formatter: (val: number) => `${val.toFixed(1)} ngày`
      },
      xaxis: {
        categories: dataset.map(d => d.title),
        labels: { formatter: (val: string) => `${val}` }
      },
      tooltip: {
        custom: function(props: any) {
          const { dataPointIndex } = props;
          const item = dataset[dataPointIndex];
          if (!item) return '';
          
          return `
            <div class="${styles.customTooltip}">
              <div class="${styles.tooltipHeader}">
                ${item.title}
              </div>
              <div class="${styles.tooltipBody}">
                <div class="${styles.tooltipRow}">
                  <span class="${styles.dot}"></span>
                  <span class="${styles.label}">Nỗ lực (Effort)</span>
                  <span class="${styles.value}"><b>${item.effort.toFixed(1)}</b> ngày</span>
                </div>
              </div>
            </div>
          `;
        }
      },
      states: {
        hover: {
          filter: {
            type: 'darken', // Có thể dùng 'lighten' hoặc 'none'
            value: 0.2 // Giá trị từ 0 đến 1, độ tương phản của hiệu ứng hover
          }
        }
      },
      colors: ["#106ebe"]
    },
    series: [
      { name: "Effort", data: dataset.map(d => d.effort) }
    ]
  };

  return (
    <HomeCell
      title="Phân loại Effort hiện tại (Tuần này)"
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
              borderBottom: "1px solid #edebe9"
            },
            link: {
              color: "#605e5c",
              selectors: {
                "&:hover": { color: "#106ebe", backgroundColor: "#eff6fc" }
              }
            },
            linkIsSelected: {
              color: "#106ebe",
              selectors: {
                "&:hover": { color: "#005a9e", backgroundColor: "#eff6fc" },
                "&::before": { backgroundColor: "#106ebe", height: 2, bottom: -1 }
              }
            }
          }}
        >
          <PivotItem headerText="Công nghệ" itemKey="technology" />
          <PivotItem headerText="Tiến độ" itemKey="phase" />
          <PivotItem headerText="Kết quả dự án" itemKey="status" />
        </Pivot>

        <div className={styles.kpiContainer}>
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Tổng effort nhóm này</span>
            <span className={styles.kpiValue}>{totalEffort.toFixed(1)} ngày</span>
          </div>
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Số danh mục phát sinh</span>
            <span className={styles.kpiValue}>{totalItemCount}</span>
          </div>
        </div>

        {dataset.length > 0 ? (
          <div className={styles.chartContainer}>
            {/* @ts-ignore */}
            <ReactApexChart 
              options={chartData.options as any} 
              series={chartData.series} 
              type="bar" 
              height={250} 
            />
          </div>
        ) : (
          <div className={styles.emptyState}>
            <Icon iconName="Inbox" className={styles.emptyStateIcon} />
            <p className={styles.emptyStateText}>
              Không có dữ liệu phát sinh trong tuần này (phạm vi: {weeklyReportsScopeLabel || "cá nhân"}).
            </p>
          </div>
        )}
      </div>
    </HomeCell>
  );
};
