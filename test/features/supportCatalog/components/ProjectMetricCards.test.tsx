import * as React from "react";
import { initializeIcons } from "@fluentui/react";
import { create } from "react-test-renderer";

import { ProjectMetricCards } from "@features/supportCatalog/components/ProjectManager/ProjectMetricCards";
import { resolveProjectStatusLabel } from "@features/supportCatalog/components/ProjectManager/ProjectFilterBar";

initializeIcons(undefined, { disableWarnings: true });

describe("ProjectMetricCards", () => {
  it("labels metrics as totals when the project list uses cursor paging", () => {
    const renderer = create(
      React.createElement(ProjectMetricCards, {
        totalCount: 42,
        activeCount: 38,
        inactiveCount: 0,
        expiredCount: 4,
        isLoading: false,
      }),
    );
    const rendered = JSON.stringify(renderer.toJSON());

    expect(rendered).toContain("Tổng số dự án");
    expect(rendered).toContain("Dự án đang hoạt động");
    expect(rendered).toContain("Dự án đã hết hạn");
    expect(rendered).not.toContain("TRÊN TRANG");
  });

  it("uses the configured label for the selected project status", () => {
    const options = [
      { value: "all", label: "Tất cả" },
      { value: "active", label: "Đang áp dụng" },
      { value: "expired", label: "Hết hạn" },
    ];

    expect(resolveProjectStatusLabel("expired", options)).toBe("Hết hạn");
  });
});
