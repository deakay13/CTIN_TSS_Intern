import { Icon, initializeIcons } from "@fluentui/react";
import * as React from "react";
import { MemoryRouter } from "react-router-dom";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

import { Breadcrumbs } from "../../../../src/features/layout/breadcrumbs/Breadcrumbs";

initializeIcons(undefined, { disableWarnings: true });

interface ITestRoute {
  readonly key: string;
  readonly path: string;
  readonly label: string;
  readonly icon: string;
}

const routes: readonly ITestRoute[] = [
  { key: "assets", path: "/assets", label: "Tài sản", icon: "Processing" },
  { key: "tickets", path: "/tickets", label: "Yêu cầu hỗ trợ", icon: "IncidentTriangle" },
  { key: "ticketDetail", path: "/tickets/:ticketId", label: "Chi tiết yêu cầu", icon: "IncidentTriangle" },
  { key: "ticketIntake", path: "/tickets/new", label: "Tạo yêu cầu", icon: "Add" },
  { key: "slaPolicies", path: "/sla-policies", label: "Quản lý SLA", icon: "Timer" },
  { key: "ticketChannels", path: "/ticket-channels", label: "Kênh tiếp nhận", icon: "ContactInfo" },
  { key: "adm", path: "/adm", label: "Quản trị hệ thống", icon: "Shield" },
];

const renderBreadcrumbs = (
  entry: string | { pathname: string; state?: Record<string, unknown> },
): ReactTestRenderer => {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(React.createElement(
      MemoryRouter,
      {
        initialEntries: [entry],
        future: { v7_relativeSplatPath: true, v7_startTransition: true },
      },
      React.createElement(Breadcrumbs, { routes }),
    ));
  });
  return renderer;
};

const getVisibleLabels = (renderer: ReactTestRenderer): string[] =>
  renderer.root.findAllByType("span")
    .map((node) => node.children.filter((child) => typeof child === "string").join(""))
    .filter(Boolean);

const getIconNames = (renderer: ReactTestRenderer): string[] =>
  renderer.root.findAllByType(Icon).map((icon) => icon.props.iconName);

describe("Breadcrumbs", () => {
  it("uses the registered label and icon for a top-level module", () => {
    const renderer = renderBreadcrumbs("/assets");

    expect(getVisibleLabels(renderer)).toEqual(["Trang chủ", "Tài sản"]);
    expect(getIconNames(renderer)).toEqual(["Home", "ChevronRight", "Processing"]);
  });

  it("uses registered metadata for both the parent module and nested action", () => {
    const renderer = renderBreadcrumbs("/tickets/new");

    expect(getVisibleLabels(renderer)).toEqual(["Trang chủ", "Yêu cầu hỗ trợ", "Tạo yêu cầu"]);
    expect(getIconNames(renderer)).toEqual([
      "Home",
      "ChevronRight",
      "IncidentTriangle",
      "ChevronRight",
      "Add",
    ]);
  });

  it("keeps the registered detail icon while showing the supplied record label", () => {
    const renderer = renderBreadcrumbs({
      pathname: "/tickets/123",
      state: { breadcrumbLabel: "TKT-00123" },
    });

    expect(getVisibleLabels(renderer)).toEqual(["Trang chủ", "Yêu cầu hỗ trợ", "TKT-00123"]);
    expect(getIconNames(renderer)).toEqual([
      "Home",
      "ChevronRight",
      "IncidentTriangle",
      "ChevronRight",
      "IncidentTriangle",
    ]);
  });

  it("nests the holiday catalog under the policy calendar breadcrumb", () => {
    const renderer = renderBreadcrumbs("/sla-policies?section=calendarExceptions");

    expect(getVisibleLabels(renderer)).toEqual([
      "Trang chủ",
      "Chính sách SLA",
      "Lịch chính sách",
      "Danh sách ngày nghỉ",
    ]);
    expect(getIconNames(renderer)).toEqual([
      "Home",
      "ChevronRight",
      "Timer",
      "ChevronRight",
      "Calendar",
      "ChevronRight",
      "Calendar",
    ]);
    expect(renderer.root.findAllByProps({ "aria-current": "page" })).toHaveLength(1);
    expect(getVisibleLabels(renderer)[3]).toBe("Danh sách ngày nghỉ");
    expect(renderer.root.findAllByType("a")[1].props.href).toBe("/sla-policies?section=definitions");
    expect(renderer.root.findAllByType("a")[2].props.href).toBe("/sla-policies?section=calendars");
  });

  it("shows email exclusions as a top-level breadcrumb", () => {
    const renderer = renderBreadcrumbs("/adm?tab=intake-email-exclusions");

    expect(getVisibleLabels(renderer)).toEqual([
      "Trang chủ",
      "Quy tắc loại trừ email",
    ]);
    expect(getIconNames(renderer)).toEqual([
      "Home",
      "ChevronRight",
      "Blocked2",
    ]);
  });

  it("shows intake channels as a top-level breadcrumb", () => {
    const renderer = renderBreadcrumbs("/ticket-channels");

    expect(getVisibleLabels(renderer)).toEqual(["Trang chủ", "Kênh tiếp nhận"]);
    expect(getIconNames(renderer)).toEqual(["Home", "ChevronRight", "ContactInfo"]);
  });
});
