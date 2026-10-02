import * as React from "react";
import ReactApexChart from "react-apexcharts";
import type { ApexOptions } from "apexcharts";
import { ReportChartFrame } from "./ReportChartFrame";
import { REPORT_CHART_COLORS } from "./ReportChartPalette";
import { buildReportChartDays, buildSlaTimelineSeries, formatReportChartDay } from "./ReportChartData";
import type { IReportSlaTimelineMetrics } from "../../../domain/models/ReportDetailModels";
import type { IReportDateRange } from "../../../domain/models/ReportQuery";

export type ReportPhase2LayoutMode = "mobile" | "tablet" | "desktop";

type SlaTimelineGroup = { key: string; label: string; rows: readonly IReportSlaTimelineMetrics[] };

export interface IReportSlaTimelineChartProps {
  readonly activeGroup: SlaTimelineGroup | undefined;
  readonly dateRange: IReportDateRange;
  readonly layoutMode: ReportPhase2LayoutMode;
}

export const ReportSlaTimelineChart: React.FC<IReportSlaTimelineChartProps> = ({ activeGroup, dateRange, layoutMode }) => {
  const days = React.useMemo(() => {
    const periodDays = buildReportChartDays(dateRange);
    if (!activeGroup || activeGroup.rows.length < 2) return periodDays;
    const groupDays = activeGroup.rows.map((row) => row.day).sort();
    return periodDays.filter((day) => day >= groupDays[0] && day <= groupDays[groupDays.length - 1]);
  }, [activeGroup, dateRange]);
  const series = React.useMemo(() => {
    return activeGroup ? buildSlaTimelineSeries(activeGroup.rows, days) : [];
  }, [activeGroup, days]);

  const options: ApexOptions = React.useMemo(() => {
    return {
      chart: {
        type: "line",
        animations: { enabled: false },
        background: "transparent",
        fontFamily: "Segoe UI, sans-serif",
        parentHeightOffset: 0,
        redrawOnParentResize: true,
        toolbar: { show: false },
      },
      colors: [
        REPORT_CHART_COLORS.warning,
        REPORT_CHART_COLORS.danger,
        REPORT_CHART_COLORS.neutral,
        REPORT_CHART_COLORS.success,
        REPORT_CHART_COLORS.violet,
      ],
      stroke: {
        curve: "straight",
        width: layoutMode === "mobile" ? 2 : 3,
        dashArray: [0, 6, 3, 8, 2],
      },
      markers: {
        size: layoutMode === "mobile" ? 4 : 3,
      },
      xaxis: {
        categories: activeGroup ? days.map(formatReportChartDay) : [],
        labels: {
          rotate: -45,
          rotateAlways: false,
          hideOverlappingLabels: true,
        },
        tooltip: {
          enabled: false,
        },
      },
      yaxis: {
        min: 0,
        max: 100,
        labels: {
          formatter: (value) => `${value}%`,
        },
      },
      tooltip: {
        y: {
          formatter: (value) => {
            if (value === null || value === undefined) return "—";
            return `${Number(value).toFixed(1)}%`;
          },
        },
      },
      legend: {
        position: "bottom",
      },
      noData: {
        text: "Không có dữ liệu để vẽ biểu đồ",
      },
    };
  }, [activeGroup, days, layoutMode]);

  const uniqueDaysCount = activeGroup ? days.length : 0;

  const height = layoutMode === "mobile" ? 280 : layoutMode === "tablet" ? 320 : 340;

  const accessibleSummary = `Biểu đồ diễn biến SLA cho ${
    activeGroup?.label || ""
  }, gồm ${uniqueDaysCount} ngày và 5 chuỗi tỷ lệ: Cảnh báo, Vi phạm, Tạm dừng, Tiếp tục, Chuyển cấp. Bảng chi tiết nằm ngay bên dưới.`;

  return (
    <ReportChartFrame
      id="sla-timeline-chart"
      accessibleSummary={accessibleSummary}
    >
      <>
        {/* @ts-expect-error ReactApexChart type issue */}
        <ReactApexChart type="line" options={options} series={series} height={height} width="100%" />
      </>
    </ReportChartFrame>
  );
};

