import * as React from "react";
import { initializeIcons } from "@fluentui/react";
import { create } from "react-test-renderer";

import { AssetMetricCards } from "@features/supportCatalog/components/AssetManager/AssetMetricCards";

initializeIcons(undefined, { disableWarnings: true });

describe("AssetMetricCards", () => {
  it("renders 7 metric cards with correct labels and values", () => {
    const renderer = create(
      React.createElement(AssetMetricCards, {
        summaryLoading: false,
        totalCount: 150,
        operatingCount: 120,
        replacedCount: 20,
        retiredCount: 10,
        vendorSupportActiveCount: 80,
        vendorSupportExpiredCount: 30,
        vendorSupportNotPurchasedCount: 40,
      }),
    );
    const rendered = JSON.stringify(renderer.toJSON());

    expect(rendered).toContain("Tổng số thiết bị");
    expect(rendered).toContain("Đang hoạt động");
    expect(rendered).toContain("Đã thay thế");
    expect(rendered).toContain("Ngưng sử dụng");
    expect(rendered).toContain("Hãng: Đang hiệu lực");
    expect(rendered).toContain("Hãng: Hết hạn");
    expect(rendered).toContain("Hãng: Chưa mua DV");

    expect(rendered).toContain("150");
    expect(rendered).toContain("120");
    expect(rendered).toContain("20");
    expect(rendered).toContain("10");
    expect(rendered).toContain("80");
    expect(rendered).toContain("30");
    expect(rendered).toContain("40");
  });
});
