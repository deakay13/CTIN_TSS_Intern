import * as React from "react";
import ReactApexChart from "react-apexcharts";
import type { ApexOptions } from "apexcharts";
import { ReportChartFrame } from "./ReportChartFrame";
import { REPORT_CHART_COLORS } from "./ReportChartPalette";
import { EmptyState } from "@core/ui";

export interface IReportSlaCompositionChartProps {
  readonly title: string;
  readonly data: readonly { readonly label: string; readonly breachedCount: number }[];
}

export const ReportSlaCompositionChart: React.FC<IReportSlaCompositionChartProps> = ({ title, data }) => {
  const hasData = React.useMemo(() => data.some((d) => d.breachedCount > 0), [data]);

  const options: ApexOptions = React.useMemo(() => {
    return {
      chart: {
        type: "pie",
        animations: { enabled: false },
        background: "transparent",
        fontFamily: "Segoe UI, sans-serif",
      },
      colors: [
        REPORT_CHART_COLORS.primary,
        REPORT_CHART_COLORS.violet,
        REPORT_CHART_COLORS.neutral,
        REPORT_CHART_COLORS.warning,
        REPORT_CHART_COLORS.success,
      ],
      labels: data.map((d) => d.label),
      legend: {
        position: "bottom",
        height: 60,
      },
      dataLabels: {
        enabled: true,
        formatter: (val) => `${Number(val).toFixed(1)}%`,
        style: {
          fontSize: "12px",
          fontFamily: "Segoe UI, sans-serif",
          colors: ["#ffffff"],
        },
        dropShadow: {
          enabled: true,
          top: 1,
          left: 1,
          blur: 1,
          color: "#000000",
          opacity: 0.45,
        },
      },
      tooltip: {
        y: {
          formatter: (value) => `${value} vi phạm`,
        },
      },
      stroke: {
        show: true,
        colors: ["#ffffff"],
        width: 1,
      },
      noData: {
        text: "Không có dữ liệu để vẽ biểu đồ",
      },
    };
  }, [data]);

  const series = React.useMemo(() => data.map((d) => d.breachedCount), [data]);

  const sortedData = [...data].sort((a, b) => b.breachedCount - a.breachedCount);
  const totalBreach = sortedData.reduce((acc, curr) => acc + curr.breachedCount, 0);
  const topEntity = sortedData.length > 0 ? sortedData[0] : null;

  const accessibleSummary = topEntity && totalBreach > 0
    ? `Biểu đồ ${title.toLowerCase()}. Tổng số ${totalBreach} vi phạm, trong đó ${topEntity.label} chiếm cao nhất với ${topEntity.breachedCount} vi phạm.`
    : `Biểu đồ ${title.toLowerCase()}, hiện không có vi phạm nào.`;

  return (
    <ReportChartFrame
      id={`sla-composition-chart-${title.replace(/\s/g, "-").toLowerCase()}`}
      title={title}
      description="Tỷ trọng số lượng vi phạm SLA."
      accessibleSummary={accessibleSummary}
    >
      {!hasData ? (
        <EmptyState
          compact
          iconName="PieDouble"
          title="Không có vi phạm SLA"
          description="Không phát sinh vi phạm SLA nào trong danh sách để hiển thị tỷ trọng."
        />
      ) : (
        <>
          {/* @ts-expect-error ReactApexChart type issue */}
          <ReactApexChart type="pie" options={options} series={series} height={300} width="100%" />
        </>
      )}
    </ReportChartFrame>
  );
};

export default ReportSlaCompositionChart;
