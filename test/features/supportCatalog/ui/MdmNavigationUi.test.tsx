import * as React from "react";
import { initializeIcons } from "@fluentui/react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { Link, MemoryRouter } from "react-router-dom";

import { MdmSectionNav } from "../../../../src/features/supportCatalog/ui/MdmPageShell";
import { MdmContextFilter } from "../../../../src/features/supportCatalog/ui/MdmContextFilter";
import { MdmRecordLink } from "../../../../src/features/supportCatalog/ui/MdmRecordLink";
import type { IMdmNavigationItem } from "../../../../src/features/supportCatalog/viewmodels/useMdmNavigationVM";

initializeIcons(undefined, { disableWarnings: true });

const items: readonly IMdmNavigationItem[] = [
  {
    key: "supportCategories",
    path: "/support-categories",
    label: "Khách hàng",
    icon: "People",
    isActive: false,
  },
  {
    key: "supportProjects",
    path: "/support-projects",
    label: "Dự án",
    icon: "ProjectCollection",
    isActive: true,
  },
];

describe("MDM shared navigation UI", () => {
  it("renders semantic links and marks the active page", () => {
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <MdmSectionNav items={items} />
        </MemoryRouter>,
      );
    });

    expect(renderer.root.findByType("nav").props["aria-label"]).toBe(
      "Điều hướng Quản lý dữ liệu nền",
    );
    const links = renderer.root.findAllByType(Link);
    expect(links.map((link) => link.props.to)).toEqual([
      "/support-categories",
      "/support-projects",
    ]);
    expect(links[1].props["aria-current"]).toBe("page");
  });

  it("renders a record link only when a destination exists", () => {
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <div>
            <MdmRecordLink
              to="/assets?projectId=7"
              ariaLabel="Xem thiết bị của Dự án PRJ-007"
            >
              PRJ-007
            </MdmRecordLink>
            <MdmRecordLink ariaLabel="Không dùng">PRJ-008</MdmRecordLink>
          </div>
        </MemoryRouter>,
      );
    });

    expect(renderer.root.findAllByType(Link)).toHaveLength(1);
    expect(renderer.root.findByType(Link).props["aria-label"]).toBe(
      "Xem thiết bị của Dự án PRJ-007",
    );
    expect(JSON.stringify(renderer.toJSON())).toContain("PRJ-008");
  });

  it("uses a clear label for matches and a view-all label for invalid or empty context", () => {
    const onClear = jest.fn();
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <MdmContextFilter
          message="Đang xem dự án của Khách hàng KH-001"
          hasMatches={true}
          onClear={onClear}
        />,
      );
    });
    expect(renderer.root.findByType("button").children).toContain("Xóa bộ lọc");

    act(() => {
      renderer.update(
        <MdmContextFilter
          message="Liên kết không hợp lệ"
          invalid={true}
          hasMatches={false}
          onClear={onClear}
        />,
      );
    });
    expect(renderer.root.findByType("button").children).toContain("Xem tất cả");
  });
});
