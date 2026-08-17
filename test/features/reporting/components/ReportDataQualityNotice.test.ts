import * as React from "react";
import { create } from "react-test-renderer";

import { ReportDataQualityNotice } from "../../../../src/features/reporting/components/ReportDataQualityNotice";
import {
  completeDataQuality,
  partialDataQuality,
} from "../helpers/reportDataQualityFixtures";

const textOf = (value: unknown): string => {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(textOf).join("");
  if (value && typeof value === "object" && "children" in value) {
    return textOf((value as { children?: unknown }).children);
  }
  return "";
};

describe("ReportDataQualityNotice", () => {
  it("renders nothing for complete, notEvaluated and absent quality", () => {
    expect(create(React.createElement(ReportDataQualityNotice)).toJSON()).toBeNull();
    expect(create(React.createElement(ReportDataQualityNotice, {
      dataQuality: completeDataQuality(10),
    })).toJSON()).toBeNull();
    expect(create(React.createElement(ReportDataQualityNotice, { dataQuality: {
      status: "notEvaluated",
      candidateTicketCount: 0,
      excludedTicketCount: 0,
      reasonCounts: {},
    } })).toJSON()).toBeNull();
  });

  it("shows one safe Vietnamese warning and no internal evidence for moderate severity", () => {
    const renderer = create(React.createElement(ReportDataQualityNotice, {
      dataQuality: partialDataQuality(100, 1),
    }));
    const notice = renderer.root.findByProps({ "data-report-quality": "partial" });
    const rendered = textOf(notice.props.children);

    expect(notice.props.role).toBe("status");
    expect(rendered).toContain("Báo cáo đang hiển thị dữ liệu một phần. Đã loại 1 phiếu có dữ liệu không hợp lệ.");
    expect(rendered).not.toContain("INVALID_DATE");
    expect(rendered).not.toContain("953");
  });

  it("shows detailed Vietnamese warning and valid ticket count for significant severity", () => {
    const renderer = create(React.createElement(ReportDataQualityNotice, {
      dataQuality: partialDataQuality(100, 10),
    }));
    const notice = renderer.root.findByProps({ "data-quality-severity": "significant" });
    const rendered = textOf(notice.props.children);

    expect(notice.props.role).toBe("status");
    expect(rendered).toContain("Cảnh báo chất lượng dữ liệu: Đã loại trừ 10 phiếu không hợp lệ (10%). Số liệu đang được tổng hợp trên 90 phiếu hợp lệ còn lại.");
  });
});
