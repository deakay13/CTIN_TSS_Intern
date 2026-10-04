import * as React from "react";
import { create } from "react-test-renderer";

import ReportKpiGrid from "../../../../src/features/reporting/components/ReportKpiGrid";

const metrics = {
  new: 1, open: 2, inProgress: 3, waiting: 4, resolved: 5,
  closed: 6, critical: 7, unassigned: 8, atRisk: 9, breached: 10,
};

describe("ReportKpiGrid", () => {
  it("opens the selected KPI from an accessible native action", () => {
    const onMetricSelect = jest.fn();
    const renderer = create(React.createElement(ReportKpiGrid, { metrics, onMetricSelect }));
    const breached = renderer.root.findByProps({ "data-metric": "breached" });

    expect(breached.type).toBe("button");
    expect(breached.props.type).toBe("button");
    expect(breached.props["aria-label"]).toBe("Mở danh sách Vi phạm SLA");
    breached.props.onClick();
    breached.props.onClick();

    expect(onMetricSelect).toHaveBeenNthCalledWith(1, "breached");
    expect(onMetricSelect).toHaveBeenNthCalledWith(2, "breached");
  });

  it("keeps KPI cards non-interactive when no callback is supplied", () => {
    const renderer = create(React.createElement(ReportKpiGrid, { metrics }));
    const breached = renderer.root.findByProps({ "data-metric": "breached" });

    expect(breached.type).toBe("div");
    expect(breached.props.onClick).toBeUndefined();
    expect(renderer.root.findAllByType("button")).toHaveLength(0);
  });
  it("distinguishes historical breaches from current risk without an urgent-action claim", () => {
    const renderer = create(React.createElement(ReportKpiGrid, { metrics }));
    const text = JSON.stringify(renderer.toJSON());
    expect(text).toContain("phiếu ghi nhận vi phạm SLA trong kỳ");
    expect(text).not.toContain("cần xử lý khẩn");
    renderer.unmount();
  });

  it("does not claim no SLA alerts when the available metrics are stale or incomplete", () => {
    const renderer = create(React.createElement(ReportKpiGrid, {
      metrics: { ...metrics, atRisk: 0, breached: 0 }, slaAssessmentAvailable: false,
    }));
    expect(JSON.stringify(renderer.toJSON())).toContain("Chưa đủ dữ liệu cập nhật");
    expect(JSON.stringify(renderer.toJSON())).not.toContain("Không ghi nhận nguy cơ");
    renderer.unmount();
  });

});
