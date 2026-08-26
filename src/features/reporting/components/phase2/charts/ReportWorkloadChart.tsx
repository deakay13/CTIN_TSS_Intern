import * as React from "react";
import ReactApexChart from "react-apexcharts";
import type { ApexOptions } from "apexcharts";
import { ReportChartFrame } from "./ReportChartFrame";
import { REPORT_CHART_COLORS } from "./ReportChartPalette";
import { buildWorkloadRanking } from "./ReportChartData";
import type { IReportWorkloadRow } from "../../../domain/models/ReportDetailModels";
import { EmptyState } from "@core/ui";

export interface IReportWorkloadChartProps {
  readonly rows: readonly IReportWorkloadRow[];
}

const MAX_X_AXIS_TICKS = 10;

const buildIntegerXAxisScale = (maximumValue: number): { readonly max: number; readonly tickAmount: number; readonly step: number } => {
  if (maximumValue <= 0) return { max: 1, tickAmount: 1, step: 1 };

  const roughStep = maximumValue / MAX_X_AXIS_TICKS;
  const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const normalizedStep = roughStep / magnitude;
  const niceFactor = normalizedStep <= 1 ? 1 : normalizedStep <= 2 ? 2 : normalizedStep <= 5 ? 5 : 10;
  const step = Math.max(1, niceFactor * magnitude);
  const max = Math.ceil(maximumValue / step) * step;

  return { max, tickAmount: max / step, step };
};

export const ReportWorkloadChart: React.FC<IReportWorkloadChartProps> = ({ rows }) => {
  // ReportWorkloadReport passes the engineer slice to this chart. Keep the
  // mapper aligned with that contract so valid engineer rows are not dropped.
  const ranking = React.useMemo(() => buildWorkloadRanking(rows, "Engineer", "assigned", 10), [rows]);
  const hasData = ranking.points.length > 0;
  const xAxisScale = React.useMemo(
    () => buildIntegerXAxisScale(Math.max(0, ...ranking.points.map((point) => point.value))),
    [ranking]
  );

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
        offsetX: 8,
        style: {
          colors: ["#334155"],
          fontSize: "13px",
          fontWeight: 600,
          fontFamily: "Segoe UI, sans-serif",
        },
        background: {
          enabled: false,
        },
        dropShadow: { enabled: false }
      },
      xaxis: {
        categories: ranking.points.map((r) => r.displayLabel),
        min: 0,
        max: xAxisScale.max + xAxisScale.step,
        tickAmount: xAxisScale.tickAmount + 1,
        labels: {
          formatter: (value) => {
            const numericValue = Number(value);
            return numericValue > xAxisScale.max ? "" : numericValue.toString();
          },
        },
      },
      yaxis: {
        labels: {
          maxWidth: 130,
          style: {
            fontSize: "11px",
            colors: ["#475569"],
          },
          formatter: (value) => {
            const str = String(value);
            return str.length > 18 ? str.substring(0, 18) + "..." : str;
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
  }, [ranking, xAxisScale]);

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
      accessibleSummary={accessibleSummary}
    >
      {!hasData ? (
        <EmptyState
          compact
          iconName="BarChartHorizontal"
          title="Không có dữ liệu phân công"
          description="Chưa có phiếu nào được phân công cho nhân viên để hiển thị biểu đồ."
        />
      ) : (
        <>
          {/* @ts-expect-error ReactApexChart type issue */}
          <ReactApexChart type="bar" options={options} series={series} height={height} width="100%" />
        </>
      )}
    </ReportChartFrame>
  );
};

export default ReportWorkloadChart;
