import * as React from "react";
import { formatDaysValue, hoursToDays } from "@core/helper";
import styles from "./WeeklyWorklogTabsWidget.module.scss";
import { HomeCell } from "../../ui/HomeCell/HomeCell";
import type { IHomeWidgetProps } from "../../../models/IHomeWidget";
import { useHomeDashboard } from "../../../context/HomeDashboardContext";
import ReactApexChart from "react-apexcharts";
import { Pivot, PivotItem, Icon } from "@fluentui/react";

type TabKey = "Project" | "Learning" | "Seminar" | "Other";

export const WeeklyWorklogTabsWidget: React.FC<IHomeWidgetProps> = ({ size }) => {
  const { loading, weeklyReportsError, weeklyReports, weeklyReportsScopeLabel } = useHomeDashboard();
  const [selectedTab, setSelectedTab] = React.useState<TabKey>("Project");

  const getEffortField = (tab: TabKey) => {
    switch (tab) {
      case "Project": return "projectEffort";
      case "Learning": return "learningEffort";
      case "Seminar": return "seminarEffort";
      case "Other": return "otherEffort";
    }
  };

  const effortField = getEffortField(selectedTab);

  const dataset = React.useMemo(() => {
    if (!weeklyReports) return [];

    const filtered = weeklyReports.filter(r => (r[effortField] as number) > 0);
    filtered.sort((a, b) => (b[effortField] as number) - (a[effortField] as number));

    return filtered.slice(0, 5);
  }, [weeklyReports, effortField]);

  const totalEffort = React.useMemo(() => {
    if (!weeklyReports) return 0;
    return weeklyReports.reduce((sum, r) => sum + (r[effortField] as number), 0);
  }, [weeklyReports, effortField]);

  const totalUserCount = React.useMemo(() => {
    if (!weeklyReports) return 0;
    return weeklyReports.filter(r => (r[effortField] as number) > 0).length;
  }, [weeklyReports, effortField]);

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
        formatter: (val: number) => `${formatDaysValue(val)} ngày`
      },
      xaxis: {
        categories: dataset.map(d => d.employeeName || d.employeeEmail.split('@')[0]),
        labels: { formatter: (val: string) => `${val}` }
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
        custom: function (props: any) {
          const { dataPointIndex } = props;
          const item = dataset[dataPointIndex];
          if (!item) return '';

          const name = item.employeeName || item.employeeEmail.split('@')[0];
          const effort = hoursToDays(item[effortField] as number);

          return `
            <div class="${styles.customTooltip}">
              <div class="${styles.tooltipHeader}">
                ${name}
              </div>
              <div class="${styles.tooltipBody}">
                <div class="${styles.tooltipRow}">
                  <span class="${styles.dot}"></span>
                  <span class="${styles.label}">Nỗ lực (Effort)</span>
                  <span class="${styles.value}"><b>${formatDaysValue(effort)}</b> ngày</span>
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
      { name: "Effort", data: dataset.map(d => hoursToDays(d[effortField] as number)) }
    ]
  };

  return (
    <HomeCell
      title="Năng suất làm việc kỳ báo cáo"
      iconName="BarChartHorizontal"
      size={size}
      isLoading={loading}
      errorMessage={weeklyReportsError}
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
                "&:hover": {
                  color: "#106ebe",
                  backgroundColor: "#eff6fc"
                }
              }
            },
            linkIsSelected: {
              color: "#106ebe",
              selectors: {
                "&:hover": {
                  color: "#005a9e",
                  backgroundColor: "#eff6fc"
                },
                "&::before": {
                  backgroundColor: "#106ebe",
                  height: 2,
                  bottom: -1
                }
              }
            }
          }}
        >
          <PivotItem headerText="Dự án" itemKey="Project" />
          <PivotItem headerText="Học Tập" itemKey="Learning" />
          <PivotItem headerText="Hội thảo" itemKey="Seminar" />
          <PivotItem headerText="Khác" itemKey="Other" />
        </Pivot>

        <div className={styles.kpiContainer}>
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Tổng effort nhóm này</span>
            <span className={styles.kpiValue}>{formatDaysValue(hoursToDays(totalEffort))} ngày</span>
          </div>
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Số nhân sự phát sinh</span>
            <span className={styles.kpiValue}>{totalUserCount}</span>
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
              Không có dữ liệu phát sinh trong kỳ đã chọn (phạm vi: {weeklyReportsScopeLabel || "cá nhân"}).
            </p>
          </div>
        )}
      </div>
    </HomeCell>
  );
};
