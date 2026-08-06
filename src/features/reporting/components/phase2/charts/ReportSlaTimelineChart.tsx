import * as React from "react";
import ReactApexChart from "react-apexcharts";
import type { ApexOptions } from "apexcharts";
import { MessageBar } from "@fluentui/react";
import { DropdownField } from "@core/ui";
import type { IDropdownOption } from "@core/models";
import { ReportChartFrame } from "./ReportChartFrame";
import { REPORT_CHART_COLORS } from "./ReportChartPalette";
import { buildSlaTimelineGroups, buildSlaTimelineSeries, formatReportChartDay } from "./ReportChartData";
import type { IReportSlaTimelineMetrics } from "../../../domain/models/ReportDetailModels";
import styles from "../ReportPhase2.module.scss";

export type ReportPhase2LayoutMode = "mobile" | "tablet" | "desktop";

export interface IReportSlaTimelineChartProps {
  readonly rows: readonly IReportSlaTimelineMetrics[];
  readonly layoutMode: ReportPhase2LayoutMode;
}

export const ReportSlaTimelineChart: React.FC<IReportSlaTimelineChartProps> = ({ rows, layoutMode }) => {
  const groups = React.useMemo(() => buildSlaTimelineGroups(rows), [rows]);

  const [selectedKey, setSelectedKey] = React.useState<string | undefined>(groups[0]?.key);

  React.useEffect(() => {
    if (groups.length > 0 && (!selectedKey || !groups.find((g) => g.key === selectedKey))) {
      setSelectedKey(groups[0].key);
    }
  }, [groups, selectedKey]);

  const activeGroup = React.useMemo(() => {
    return groups.find((g) => g.key === selectedKey) || groups[0];
  }, [groups, selectedKey]);

  const series = React.useMemo(() => {
    return activeGroup ? buildSlaTimelineSeries(activeGroup.rows) : [];
  }, [activeGroup]);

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
        categories: activeGroup ? activeGroup.rows.map((r) => formatReportChartDay(r.day)) : [],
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
  }, [activeGroup, layoutMode]);

  const dropdownOptions: IDropdownOption[] = React.useMemo(() => {
    return groups.map((g) => ({
      value: g.key,
      label: g.label,
    }));
  }, [groups]);

  const onChangeGroup = React.useCallback((val: string) => {
    setSelectedKey(val);
  }, []);

  const uniqueDaysCount = activeGroup ? new Set(activeGroup.rows.map((r) => r.day)).size : 0;
  const hasEnoughData = uniqueDaysCount >= 4;

  const height = layoutMode === "mobile" ? 280 : layoutMode === "tablet" ? 320 : 340;

  const accessibleSummary = `Biểu đồ diễn biến SLA cho ${
    activeGroup?.label || ""
  }, gồm ${uniqueDaysCount} ngày và 5 chuỗi tỷ lệ: Cảnh báo, Vi phạm, Tạm dừng, Tiếp tục, Chuyển cấp. Bảng chi tiết nằm ngay bên dưới.`;

  const controls = (
    <div className={styles.chartControl}>
      <DropdownField
        label="Nhóm SLA"
        value={selectedKey}
        options={dropdownOptions}
        onChange={onChangeGroup}
        searchable={groups.length > 5}
        searchPlaceholder="Tìm kiếm..."
      />
    </div>
  );

  return (
    <ReportChartFrame
      id="sla-timeline-chart"
      description="Tỷ lệ các sự kiện SLA phát sinh theo ngày."
      accessibleSummary={accessibleSummary}
      controls={controls}
    >
      {!hasEnoughData ? (
        <MessageBar>Chưa đủ dữ liệu theo ngày để hiển thị xu hướng. Vui lòng xem bảng chi tiết bên dưới.</MessageBar>
      ) : (
        <>
          {/* @ts-expect-error ReactApexChart type issue */}
          <ReactApexChart type="line" options={options} series={series} height={height} width="100%" />
        </>
      )}
    </ReportChartFrame>
  );
};
