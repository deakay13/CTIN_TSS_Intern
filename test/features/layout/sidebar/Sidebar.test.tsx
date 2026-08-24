import * as React from "react";
import { create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";

import { Sidebar } from "../../../../src/features/layout/sidebar/Sidebar";

describe("Sidebar", () => {
  it("shows Support Catalog items in the Customer-to-Device-to-Project order", () => {
    const renderer = create(
      <MemoryRouter initialEntries={["/support-categories"]}>
        <Sidebar />
      </MemoryRouter>,
    );

    const renderedMenu = JSON.stringify(renderer.toJSON());
    const customerPosition = renderedMenu.indexOf("Khách hàng");
    const devicePosition = renderedMenu.indexOf("Thiết bị");
    const projectPosition = renderedMenu.indexOf("Dự án hỗ trợ");

    expect(customerPosition).toBeGreaterThanOrEqual(0);
    expect(devicePosition).toBeGreaterThan(customerPosition);
    expect(projectPosition).toBeGreaterThan(devicePosition);
  });
});
