import * as React from "react";
import * as renderer from "react-test-renderer";
import { ReportWorkloadChart } from "../../../../src/features/reporting/components/phase2/charts/ReportWorkloadChart";
import { MessageBar } from "@fluentui/react";
import type { IReportWorkloadRow } from "../../../../src/features/reporting/domain/models/ReportDetailModels";

jest.mock("react-apexcharts", () => {
  const ReactRuntime = require("react");
  const MockApexChart = (props: unknown) => {
    return ReactRuntime.createElement("apex-chart", props);
  };
  return { __esModule: true, default: MockApexChart };
});

describe("ReportWorkloadChart", () => {
  const baseWorkloadRow = (groupKey: string, groupLabel: string, assigned: number, inProgress: number): IReportWorkloadRow => ({
    groupKind: "Engineer",
    groupKey,
    groupLabel,
    assigned,
    inProgress,
    waiting: 0,
    closed: 0,
    overdue: { kind: "count", value: 0 },
    worklogDuration: { kind: "minutes", value: 0 }
  });

  it("renders fallback message when no engineer data", () => {
    const tree = renderer.create(<ReportWorkloadChart rows={[]} />);
    const root = tree.root;
    
    expect(root.findAllByType(MessageBar)).toHaveLength(1);
    expect(root.findAllByProps({ type: "bar" }).filter((node: renderer.ReactTestInstance) => (node.type as string) === "apex-chart")).toHaveLength(0);
  });

  it("renders chart when data is present", () => {
    const rows = [
      baseWorkloadRow("eng-1", "Nguyen Van A", 5, 2),
      baseWorkloadRow("eng-2", "Le Thi B", 1, 0),
    ];
    
    const tree = renderer.create(<ReportWorkloadChart rows={rows} />);
    const root = tree.root;
    
    expect(root.findAllByType(MessageBar)).toHaveLength(0);
    
    const charts = root.findAllByProps({ type: "bar" }).filter((node: renderer.ReactTestInstance) => (node.type as string) === "apex-chart");
    expect(charts).toHaveLength(1);
    
    // 2 engineers -> height = Math.max(200, 2 * 36 + 60) = 200
    expect(charts[0].props.height).toBe(200);

    const xaxis = charts[0].props.options.xaxis;
    expect(xaxis).toMatchObject({ min: 0, max: 6, tickAmount: 6 });
    expect(xaxis.labels.formatter("0.5")).toBe("0.5");
    expect(xaxis.labels.formatter("5")).toBe("5");
    expect(xaxis.labels.formatter("6")).toBe("");
  });

  it("uses a bounded whole-number scale for larger ticket counts", () => {
    const rows = [baseWorkloadRow("eng-1", "Nguyen Van A", 37, 2)];
    const tree = renderer.create(<ReportWorkloadChart rows={rows} />);
    const chart = tree.root.findAllByProps({ type: "bar" })
      .filter((node: renderer.ReactTestInstance) => (node.type as string) === "apex-chart")[0];

    expect(chart.props.options.xaxis).toMatchObject({ min: 0, max: 45, tickAmount: 9 });
  });

  it("calculates dynamic height for many engineers", () => {
    const rows = Array.from({ length: 10 }).map((_, i) => baseWorkloadRow(`eng-${i}`, `Engineer ${i}`, i, 0));
    
    const tree = renderer.create(<ReportWorkloadChart rows={rows} />);
    const root = tree.root;
    
    const charts = root.findAllByProps({ type: "bar" }).filter((node: renderer.ReactTestInstance) => (node.type as string) === "apex-chart");
    
    // 10 engineers -> height = Math.max(200, 10 * 36 + 60) = 420
    expect(charts[0].props.height).toBe(420);
  });
});
