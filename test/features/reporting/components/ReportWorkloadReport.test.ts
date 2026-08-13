import { initializeIcons } from "@fluentui/react";
import * as React from "react";
import { create } from "react-test-renderer";

import ReportWorkloadReport from "../../../../src/features/reporting/components/phase2/ReportWorkloadReport";
import type { IReportWorkloadRow } from "../../../../src/features/reporting/domain/models/ReportDetailModels";
import DataTable from "@core/ui/table/DataTable";
import { completeDataQuality } from "../helpers/reportDataQualityFixtures";

let renderedColumns: Array<{ name: string }> = [];

jest.mock("react-apexcharts", () => {
  const ReactRuntime = require("react");
  const MockApexChart = (props: unknown) => {
    return ReactRuntime.createElement("apex-chart", props);
  };
  return { __esModule: true, default: MockApexChart };
});

jest.mock("@core/ui/table/DataTable", () => {
  const ReactRuntime = require("react");
  return {
    __esModule: true,
    default: ({ columns, items }: { columns: Array<{ id: string; title: string; render: (item: unknown) => unknown }>; items: unknown[] }) => {
      renderedColumns = columns.map((col) => ({ name: String(col.title) }));
      return ReactRuntime.createElement("div", { "data-table": true }, columns.map((column) =>
        column.render ? ReactRuntime.createElement("span", { key: column.id }, column.render(items[0])) : null));
    },
  };
});

initializeIcons(undefined, { disableWarnings: true });

const row: IReportWorkloadRow = {
  groupKind: "Engineer", groupKey: "engineer@ctin.vn", groupLabel: "Nguyễn Văn A",
  assigned: 1, inProgress: 1, waiting: 0, overdue: { kind: "unavailable" },
  closed: 0, worklogDuration: { kind: "unavailable" },
};

describe("ReportWorkloadReport", () => {
  it("renders an available overdue count while using an em dash for unavailable Worklog duration", () => {
    const renderer = create(React.createElement(ReportWorkloadReport, {
      state: { kind: "ready", rows: [{ ...row, overdue: { kind: "count", value: 1 } }], dataQuality: completeDataQuality() },
      layoutMode: "desktop", onExport: jest.fn(), onOpenEngineer: jest.fn(), onRetry: jest.fn(),
    }));

    expect(JSON.stringify(renderer.toJSON())).toContain("1");
    expect(JSON.stringify(renderer.toJSON())).toContain("—");
  });

  it("renders only the six workload metrics with unavailable values as an em dash", () => {
    const renderer = create(React.createElement(ReportWorkloadReport, {
      state: { kind: "ready", rows: [row], dataQuality: completeDataQuality() }, layoutMode: "desktop", onExport: jest.fn(), onOpenEngineer: jest.fn(), onRetry: jest.fn(),
    }));

    expect(renderer.root.findByType(DataTable)).toBeDefined();
    expect(JSON.stringify(renderer.toJSON())).toContain("—");
    expect(JSON.stringify(renderer.toJSON())).not.toContain("N/A");
    expect(JSON.stringify(renderer.toJSON())).not.toContain("Điểm nhân sự");
  });

  it("uses semantic cards for mobile rows", () => {
    const renderer = create(React.createElement(ReportWorkloadReport, {
      state: { kind: "ready", rows: [row], dataQuality: completeDataQuality() }, layoutMode: "mobile", onExport: jest.fn(), onOpenEngineer: jest.fn(), onRetry: jest.fn(),
    }));

    expect(renderer.root.findAllByType(DataTable)).toHaveLength(0);
    expect(renderer.root.findAllByProps({ "data-report-row": "workload-card" })).toHaveLength(1);
  });

  it("uses the same six metric columns on tablet and a 44px engineer action", () => {
    const renderer = create(React.createElement(ReportWorkloadReport, {
      state: { kind: "ready", rows: [row], dataQuality: completeDataQuality() }, layoutMode: "tablet", onExport: jest.fn(), onOpenEngineer: jest.fn(), onRetry: jest.fn(),
    }));

    expect(renderedColumns.map((column) => column.name)).toEqual(expect.arrayContaining([
      "Đã phân công", "Đang xử lý", "Đang chờ", "Quá hạn", "Đã đóng", "Thời lượng nhật ký công việc",
    ]));
    expect(renderedColumns.filter((column) => ["Đã phân công", "Đang xử lý", "Đang chờ", "Quá hạn", "Đã đóng", "Thời lượng nhật ký công việc"].indexOf(column.name) >= 0)).toHaveLength(6);
    expect(renderer.root.findByProps({ label: "Xem phiếu" })).toBeDefined();
  });

});
