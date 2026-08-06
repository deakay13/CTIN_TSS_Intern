import * as React from "react";
import ReactApexChart from "react-apexcharts";
import type { ApexOptions } from "apexcharts";
import { MessageBar } from "@fluentui/react";
import { ReportChartFrame } from "./ReportChartFrame";
import { REPORT_CHART_COLORS } from "./ReportChartPalette";
import { buildWorkloadRanking } from "./ReportChartData";
import type { IReportWorkloadRow } from "../../../domain/models/ReportDetailModels";

export interface IReportWorkloadChartProps {
  readonly rows: readonly IReportWorkloadRow[];
}

export const ReportWorkloadChart: React.FC<IReportWorkloadChartProps> = ({ rows }) => {
  // ReportWorkloadReport passes the engineer slice to this chart. Keep the
  // mapper aligned with that contract so valid engineer rows are not dropped.
  const ranking = React.useMemo(() => buildWorkloadRanking(rows, "Engineer", "assigned", 10), [rows]);
  const hasData = ranking.points.length > 0;

  const options: ApexOptions = React.useMemo(() => {
    return {
      chart: {
        type: "bar",
        animations: { enabled: false },
        background: "transparent",
        fontFamily: "Segoe UI, sans-serif",
        parentHeightOffset: 0,
        redrawOnParentResize: true,
        toolbar: { show: false },
      },
      plotOptions: {
        bar: {
          horizontal: true,
          dataLabels: {
            position: "top",
          },
        },
      },
      colors: [REPORT_CHART_COLORS.primary],
      grid: {
        xaxis: { lines: { show: false } },
        yaxis: { lines: { show: true }, strokeDashArray: 4 },
      },
      dataLabels: {
        enabled: true,
        textAnchor: "start",
        offsetX: 5,
        style: {
          colors: ["#0f172a"],
          fontSize: "12px",
          fontFamily: "Segoe UI, sans-serif",
        },
        background: {
          enabled: true,
          foreColor: "#0f172a",
          padding: 2,
          borderRadius: 2,
          borderWidth: 1,
          borderColor: "#ffffff",
          dropShadow: { enabled: false },
        },
        dropShadow: { enabled: false }
      },
      xaxis: {
        categories: ranking.points.map((r) => r.displayLabel),
        labels: {
          formatter: (value) => Math.round(Number(value)).toString(),
        },
      },
      yaxis: {
        labels: {
          formatter: (value) => {
            const str = String(value);
            return str.length > 15 ? str.substring(0, 15) + "..." : str;
          },
        },
      },
      tooltip: {
        y: {
          formatter: (value, { dataPointIndex }) => {
            const assignee = ranking.points[dataPointIndex]?.displayLabel || "";
            return `${assignee}: ${value} ticket`;
          },
        },
      },
      noData: {
        text: "Không có dữ liệu để vẽ biểu đồ",
      },
    };
  }, [ranking]);

  const series = React.useMemo(() => {
    return [
      {
        name: "Số lượng ticket",
        data: ranking.points.map((r) => r.value),
      },
    ];
  }, [ranking]);

  const height = Math.max(200, ranking.points.length * 36 + 60);

  const topAssignee = ranking.points.length > 0 ? ranking.points[0] : null;
  const accessibleSummary = topAssignee
    ? `Biểu đồ xếp hạng khối lượng công việc, hiển thị số lượng ticket được giao cho ${ranking.points.length} nhân viên. ${topAssignee.displayLabel} đang có nhiều ticket nhất với ${topAssignee.value} ticket.`
    : "Biểu đồ xếp hạng khối lượng công việc, hiện không có dữ liệu.";

  return (
    <ReportChartFrame
      id="workload-chart"
      title="Xếp hạng khối lượng công việc"
      description="Số lượng ticket đang mở hoặc đã xử lý của các nhân viên."
      accessibleSummary={accessibleSummary}
    >
      {!hasData ? (
        <MessageBar>Không có dữ liệu công việc được giao.</MessageBar>
      ) : (
        <>
          {/* @ts-expect-error ReactApexChart type issue */}
          <ReactApexChart type="bar" options={options} series={series} height={height} width="100%" />
        </>
      )}
    </ReportChartFrame>
  );
};
