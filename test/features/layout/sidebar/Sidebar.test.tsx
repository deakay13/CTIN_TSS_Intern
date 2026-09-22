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
    const projectPosition = renderedMenu.indexOf("Dự án");

    expect(customerPosition).toBeGreaterThanOrEqual(0);
    expect(devicePosition).toBeGreaterThan(customerPosition);
    expect(projectPosition).toBeGreaterThan(devicePosition);
  });

  it("shows the ticket channel destination inside Support Catalog when not hidden", () => {
    const renderer = create(
      <MemoryRouter initialEntries={["/support-categories"]}>
        <Sidebar />
      </MemoryRouter>,
    );

    expect(JSON.stringify(renderer.toJSON())).toContain("Kênh tiếp nhận");
  });

  it("hides the ticket channel destination before or without a view grant", () => {
    const renderer = create(
      <MemoryRouter initialEntries={["/support-categories"]}>
        <Sidebar hiddenItemIds={["ticketChannels"]} />
      </MemoryRouter>,
    );

    expect(JSON.stringify(renderer.toJSON())).not.toContain("Kênh tiếp nhận");
  });

  it("keeps the shared holiday catalog inside the policy calendar flow", () => {
    const renderer = create(
      <MemoryRouter initialEntries={["/sla-policies?section=calendars"]}>
        <Sidebar />
      </MemoryRouter>,
    );

    const renderedMenu = JSON.stringify(renderer.toJSON());

    expect(renderedMenu).toContain("Lịch chính sách");
    expect(renderedMenu).not.toContain("Danh sách ngày nghỉ");
  });

  it("keeps SLA navigation active for the internal holiday catalog route", () => {
    const renderer = create(
      <MemoryRouter initialEntries={["/sla-policies?section=calendarExceptions"]}>
        <Sidebar />
      </MemoryRouter>,
    );

    const activeButtons = renderer.root.findAll(
      (node) => node.type === "button" && node.props["aria-current"] === "page",
    );

    expect(activeButtons).toHaveLength(1);
    expect(activeButtons[0].props["aria-label"]).toBe("Quản lý SLA");
  });

  it.each([
    "/adm?tab=teams",
    "/adm?tab=teams&view=capabilities",
  ])("groups team and capability navigation for %s", (entry) => {
    const renderer = create(
      <MemoryRouter initialEntries={[entry]}>
        <Sidebar />
      </MemoryRouter>,
    );

    const renderedMenu = JSON.stringify(renderer.toJSON());
    const groupedButton = renderer.root.findAllByType("button").find((button) =>
      button.findAll((node) => node.type === "span" && node.children.includes("Nhóm và năng lực")).length > 0,
    );

    expect(renderedMenu).toContain("Nhóm và năng lực");
    expect(renderedMenu).not.toContain("Nhóm hỗ trợ");
    expect(renderedMenu).not.toContain("Ma trận năng lực");
    expect(groupedButton?.props.className).toContain("active");
  });

  it("shows the email exclusion rules destination in system administration", () => {
    const renderer = create(
      <MemoryRouter initialEntries={["/adm?tab=intake-email-exclusions"]}>
        <Sidebar />
      </MemoryRouter>,
    );

    expect(JSON.stringify(renderer.toJSON())).toContain("Quy tắc loại trừ email");
  });

  it.each([
    ["/assets", "Danh mục hỗ trợ"],
    ["/assets?section=rma", "RMA"],
    ["/assets?rmaId=12&section=rma", "RMA"],
    ["/assets?deviceId=501&section=rma&rmaId=12", "RMA"],
  ])("activates the query-aware destination for %s", (entry, expectedLabel) => {
    const renderer = create(
      <MemoryRouter initialEntries={[entry]}>
        <Sidebar />
      </MemoryRouter>,
    );
    const activeButtons = renderer.root.findAll(
      (node) => node.type === "button" && node.props["aria-current"] === "page",
    );

    expect(activeButtons).toHaveLength(1);
    expect(activeButtons[0].props["aria-label"]).toBe(expectedLabel);
  });

  it("hides the RMA destination before or without a read grant", () => {
    const renderer = create(
      <MemoryRouter initialEntries={["/assets"]}>
        <Sidebar hiddenItemIds={["rma"]} />
      </MemoryRouter>,
    );

    const labels = renderer.root.findAllByType("button").map((button) => button.props["aria-label"]);
    expect(labels).not.toContain("RMA");
  });

  it("hides an expandable group when all of its children are hidden", () => {
    const renderer = create(
      <MemoryRouter initialEntries={["/"]}>
        <Sidebar hiddenItemIds={["frmTemplates", "frmEmailTemplates"]} />
      </MemoryRouter>,
    );

    const labels = renderer.root.findAllByType("button").map((button) => button.props["aria-label"]);
    expect(labels).not.toContain("Biểu mẫu");
    expect(JSON.stringify(renderer.toJSON())).not.toContain("Mẫu email");
  });
});
