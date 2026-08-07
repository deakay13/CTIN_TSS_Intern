import * as React from "react";
import * as renderer from "react-test-renderer";
import { ReportSlaCompositionChart } from "../../../../src/features/reporting/components/phase2/charts/ReportSlaCompositionChart";
import { MessageBar } from "@fluentui/react";

jest.mock("react-apexcharts", () => {
  const ReactRuntime = require("react");
  const MockApexChart = (props: unknown) => {
    return ReactRuntime.createElement("apex-chart", props);
  };
  return { __esModule: true, default: MockApexChart };
});

describe("ReportSlaCompositionChart", () => {
  it("renders fallback message when no breaches", () => {
    const data = [
      { label: "CUST1", breachedCount: 0 },
      { label: "CUST2", breachedCount: 0 },
    ];
    
    const tree = renderer.create(<ReportSlaCompositionChart title="Test Chart" data={data} />);
    const root = tree.root;
    
    expect(root.findAllByType(MessageBar)).toHaveLength(1);
    expect(root.findAllByProps({ type: "pie" }).filter((node: renderer.ReactTestInstance) => (node.type as string) === "apex-chart")).toHaveLength(0);
  });

  it("renders chart when at least one breach exists", () => {
    const data = [
      { label: "CUST1", breachedCount: 0 },
      { label: "CUST2", breachedCount: 5 },
    ];
    
    const tree = renderer.create(<ReportSlaCompositionChart title="Test Chart" data={data} />);
    const root = tree.root;
    
    expect(root.findAllByType(MessageBar)).toHaveLength(0);
    
    const charts = root.findAllByProps({ type: "pie" }).filter((node: renderer.ReactTestInstance) => (node.type as string) === "apex-chart");
    expect(charts).toHaveLength(1);
    expect(charts[0].props.height).toBe(300);
    expect(charts[0].props.options.legend.height).toBe(60);
  });
});
