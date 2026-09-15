import * as React from "react";
import { initializeIcons } from "@fluentui/react";
import { create } from "react-test-renderer";

import { CategoryMetricCards } from "@features/supportCatalog/components/CategoryManager/CategoryMetricCards";

initializeIcons(undefined, { disableWarnings: true });

describe("CategoryMetricCards", () => {
  it("renders metric cards with correct labels and values", () => {
    const renderer = create(
      React.createElement(CategoryMetricCards, {
        totalCount: 20,
        activeCount: 18,
        inactiveCount: 2,
        isLoading: false,
      }),
    );
    const rendered = JSON.stringify(renderer.toJSON());

    expect(rendered).toContain("Tổng số khách hàng");
    expect(rendered).toContain("Khách hàng đang hoạt động");
    expect(rendered).toContain("Khách hàng không hoạt động");
    expect(rendered).toContain("20");
    expect(rendered).toContain("18");
    expect(rendered).toContain("2");
  });

  it("handles clickable status callback", () => {
    const onStatusClick = jest.fn();
    const renderer = create(
      React.createElement(CategoryMetricCards, {
        totalCount: 20,
        activeCount: 18,
        inactiveCount: 2,
        isLoading: false,
        onStatusClick,
      }),
    );
    const root = renderer.root;
    const cards = root.findAllByProps({ role: "button" });
    expect(cards.length).toBe(3);

    cards[1].props.onClick();
    expect(onStatusClick).toHaveBeenCalledWith("active");

    cards[2].props.onClick();
    expect(onStatusClick).toHaveBeenCalledWith("inactive");

    cards[0].props.onClick();
    expect(onStatusClick).toHaveBeenCalledWith("all");
  });
});
