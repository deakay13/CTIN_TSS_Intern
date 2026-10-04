import * as React from "react";
import * as renderer from "react-test-renderer";
import { ReportSlaTimelineChart } from "../../../../src/features/reporting/components/phase2/charts/ReportSlaTimelineChart";
import type { IReportSlaTimelineMetrics } from "../../../../src/features/reporting/domain/models/ReportDetailModels";

jest.mock("react-apexcharts", () => {
  const ReactRuntime = require("react");
  return { __esModule: true, default: (props: unknown) => ReactRuntime.createElement("apex-chart", props) };
});

const row: IReportSlaTimelineMetrics = {
  day: "2026-09-24",
  bucketStartUtc: "2026-09-23T17:00:00.000Z",
  bucketEndUtc: "2026-09-24T17:00:00.000Z",
  severityKey: "Critical",
  slaDefinitionKey: "SLA-01:v1",
  eligibleTicketSlaCount: 10,
  warning: { eventCount: 1, affectedTicketSlaCount: 1, rate: 0.1, availability: "available" },
  breach: { eventCount: 0, affectedTicketSlaCount: 0, rate: 0, availability: "available" },
  pause: { eventCount: 0, affectedTicketSlaCount: 0, rate: 0, availability: "available" },
  resume: { eventCount: 0, affectedTicketSlaCount: 0, rate: 0, availability: "available" },
  escalation: { eventCount: 0, affectedTicketSlaCount: 0, rate: null, availability: "unavailable" },
};

it("renders the full selected period while preserving gaps before the SLA group exists", () => {
  const tree = renderer.create(
    <ReportSlaTimelineChart
      activeGroup={{ key: "Critical::SLA-01:v1", label: "Critical · SLA-01", rows: [row] }}
      dateRange={{
        fromInclusive: "2026-08-31T17:00:00.000Z",
        toExclusive: "2026-09-30T17:00:00.000Z",
        timeZone: "Asia/Ho_Chi_Minh",
      }}
      layoutMode="desktop"
    />,
  );
  const chart = tree.root.findByType("apex-chart");

  expect(chart.props.options.xaxis.categories).toHaveLength(30);
  expect(chart.props.options.xaxis.categories[0]).toBe("01/09/2026");
  expect(chart.props.options.xaxis.categories[29]).toBe("30/09/2026");
  expect(chart.props.series[0].data.slice(0, 23)).toEqual(Array(23).fill(null));
  expect(chart.props.series[0].data[23]).toBe(10);
});
