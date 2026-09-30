import * as React from "react";
import { readFileSync } from "fs";
import { join } from "path";
import { act, create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";

import { Sidebar } from "../../../../src/features/layout/sidebar/Sidebar";

describe("Sidebar", () => {
  const stylesheet = readFileSync(
    join(process.cwd(), "src/features/layout/sidebar/Sidebar.module.scss"),
    "utf8",
  );

  it("groups navigation destinations in the requested order", () => {
    const renderer = create(
      <MemoryRouter initialEntries={["/"]}>
        <Sidebar />
      </MemoryRouter>,
    );

    const renderedMenu = JSON.stringify(renderer.toJSON());
    const operationsHeading = renderedMenu.indexOf("DANH MỤC & VẬN HÀNH");
    const rmaPosition = renderedMenu.indexOf("RMA");
    const catalogPosition = renderedMenu.indexOf("Danh mục hỗ trợ");
    const slaPosition = renderedMenu.indexOf("Quản lý SLA");
    const importPosition = renderedMenu.indexOf("Nhập dữ liệu");
    const utilitiesHeading = renderedMenu.indexOf("THIẾT LẬP & TIỆN ÍCH");
    const formPosition = renderedMenu.indexOf("Biểu mẫu");
    const intakeSettingsPosition = renderedMenu.indexOf("Thiết lập tiếp nhận");
    const administrationPosition = renderedMenu.indexOf("Quản trị hệ thống");

    expect(renderedMenu).not.toContain("NGHIỆP VỤ");
    expect(operationsHeading).toBeGreaterThan(rmaPosition);
    expect(catalogPosition).toBeGreaterThan(operationsHeading);
    expect(slaPosition).toBeGreaterThan(catalogPosition);
    expect(importPosition).toBeGreaterThan(slaPosition);
    expect(utilitiesHeading).toBeGreaterThan(importPosition);
    expect(formPosition).toBeGreaterThan(utilitiesHeading);
    expect(intakeSettingsPosition).toBeGreaterThan(formPosition);
    expect(administrationPosition).toBeGreaterThan(intakeSettingsPosition);
  });

  it("hides section headings when the sidebar is collapsed", () => {
    const renderer = create(
      <MemoryRouter initialEntries={["/"]}>
        <Sidebar />
      </MemoryRouter>,
    );

    act(() => {
      renderer.root.findByProps({ "aria-label": "Thu gọn menu" }).props.onClick();
    });

    const renderedMenu = JSON.stringify(renderer.toJSON());
    expect(renderedMenu).not.toContain("DANH MỤC & VẬN HÀNH");
    expect(renderedMenu).not.toContain("THIẾT LẬP & TIỆN ÍCH");
  });

  it.each([
    { width: 375, label: "mobile" },
    { width: 900, label: "tablet" },
    { width: 1280, label: "desktop" },
  ])("keeps grouped navigation usable at $width px ($label)", ({ width }) => {
    expect(stylesheet).toContain(".sidebarSectionTitle");
    expect(stylesheet).toContain("@media (max-width: 768px)");
    if (width <= 768) {
      expect(stylesheet).toContain("width: min(300px, calc(100vw - 48px))");
    } else {
      expect(stylesheet).toMatch(/\.sidebar\.expanded\s*\{[\s\S]*?width:\s*300px/);
    }
  });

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

  it("shows the intake settings destinations in their own utility group", () => {
    const renderer = create(
      <MemoryRouter initialEntries={["/support-categories"]}>
        <Sidebar />
      </MemoryRouter>,
    );

    const renderedMenu = JSON.stringify(renderer.toJSON());
    const intakeSettingsPosition = renderedMenu.indexOf("Thiết lập tiếp nhận");

    expect(intakeSettingsPosition).toBeGreaterThanOrEqual(0);
    expect(renderedMenu.indexOf("Kênh tiếp nhận")).toBeGreaterThan(intakeSettingsPosition);
    expect(renderedMenu.indexOf("Quy tắc loại trừ email")).toBeGreaterThan(intakeSettingsPosition);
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

  it("shows the email exclusion rules destination in intake settings", () => {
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
