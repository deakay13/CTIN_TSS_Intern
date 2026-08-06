import * as React from "react";
import * as renderer from "react-test-renderer";
import { ReportSlaTimelineChart } from "../../../../src/features/reporting/components/phase2/charts/ReportSlaTimelineChart";
import { MessageBar, Dropdown } from "@fluentui/react";
import type { IReportSlaTimelineMetrics } from "../../../../src/features/reporting/domain/models/ReportDetailModels";

jest.mock("react-apexcharts", () => {
  const ReactRuntime = require("react");
  const MockApexChart = (props: unknown) => {
    return ReactRuntime.createElement("apex-chart", props);
  };
  return { __esModule: true, default: MockApexChart };
});

describe("ReportSlaTimelineChart", () => {
  const baseSlaRow = (bucket: string, severityKey: string, slaDef: string): IReportSlaTimelineMetrics => ({
    day: bucket,
    bucketStartUtc: `${bucket}T00:00:00Z`,
    bucketEndUtc: `${bucket}T23:59:59Z`,
    severityKey,
    slaDefinitionKey: slaDef,
    eligibleTicketSlaCount: 10,
    warning: { eventCount: 1, affectedTicketSlaCount: 1, rate: 0.1, availability: "available" },
    breach: { eventCount: 0, affectedTicketSlaCount: 0, rate: null, availability: "unavailable" },
    pause: { eventCount: 0, affectedTicketSlaCount: 0, rate: null, availability: "unavailable" },
    resume: { eventCount: 0, affectedTicketSlaCount: 0, rate: null, availability: "unavailable" },
    escalation: { eventCount: 0, affectedTicketSlaCount: 0, rate: null, availability: "unavailable" },
  });

  const getRows = (count: number, severity = "Critical", slaDef = "SLA-01") => {
    return Array.from({ length: count }).map((_, i) => baseSlaRow(`2026-07-${10 + i}`, severity, slaDef));
  };

  it("renders fallback message when less than 4 days of data", () => {
    const rows = getRows(3);
    const tree = renderer.create(<ReportSlaTimelineChart rows={rows} layoutMode="desktop" />);
    const root = tree.root;
    
    // Should render MessageBar
    expect(root.findAllByType(MessageBar)).toHaveLength(1);
    
    // Should NOT render apex-chart
    expect(root.findAllByProps({ type: "line" }).filter((node: renderer.ReactTestInstance) => (node.type as string) === "apex-chart")).toHaveLength(0);
  });

  it("renders chart when >= 4 days of data", () => {
    const rows = getRows(4);
    const tree = renderer.create(<ReportSlaTimelineChart rows={rows} layoutMode="desktop" />);
    const root = tree.root;
    
    // Should NOT render MessageBar
    expect(root.findAllByType(MessageBar)).toHaveLength(0);
    
    // Should render apex-chart
    const charts = root.findAllByProps({ type: "line" }).filter((node: renderer.ReactTestInstance) => (node.type as string) === "apex-chart");
    expect(charts).toHaveLength(1);
    expect(charts[0].props.height).toBe(340); // Desktop height
  });

  it("renders Dropdown with options", () => {
    const rows = [...getRows(4, "Critical", "SLA-01"), ...getRows(4, "High", "SLA-02")];
    const tree = renderer.create(<ReportSlaTimelineChart rows={rows} layoutMode="desktop" />);
    const root = tree.root;
    
    const dropdown = root.findByType(Dropdown);
    expect(dropdown.props.options).toHaveLength(2);
    expect(dropdown.props.options[0].text).toBe("Nghiêm trọng · SLA-01");
  });
});
