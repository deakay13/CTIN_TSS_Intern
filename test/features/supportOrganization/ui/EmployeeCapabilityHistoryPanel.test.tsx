import * as React from "react";
import { act, create, ReactTestRenderer } from "react-test-renderer";
import { DefaultButton, MessageBar, Spinner } from "@fluentui/react";

let mockViewportWidth = 1280;
jest.mock("@core/hooks", () => ({
  useIsMobile: (breakpoint = 768) => mockViewportWidth <= breakpoint,
}));

jest.mock("@core/ui", () => {
  const React = require("react");
  return {
    SidePanel: (props: any) =>
      props.isOpen
        ? React.createElement("side-panel", props, props.children)
        : null,
  };
});

import { EmployeeCapabilityHistoryPanel } from "@features/supportOrganization/ui/components/EmployeeCapabilityHistoryPanel";
import type { IAuditHistoryState } from "@core/ui/AuditHistoryPanel";
import type { IAuditVersionViewModel } from "@core/audit/models/IAuditVersion";

const mockVersions: IAuditVersionViewModel[] = [
  {
    versionLabel: "2.0",
    created: new Date(2026, 7, 26, 14, 30),
    createdByName: "Nguyễn Văn An",
    createdByEmail: "an.nv@ctin.vn",
    fields: {},
    changes: [
      {
        fieldName: "Region",
        fieldLabel: "Khu vực",
        oldValue: "Miền Bắc",
        newValue: "Miền Trung",
      },
      {
        fieldName: "IsActive",
        fieldLabel: "Trạng thái",
        oldValue: "true",
        newValue: "false",
      },
    ],
  },
];

const mockLongVersion: IAuditVersionViewModel = {
  versionLabel: "1.0",
  created: new Date(2026, 7, 25, 9, 0),
  createdByName: "Trần Thị Bình",
  createdByEmail: "binh.tt@ctin.vn",
  fields: {},
  changes: [
    { fieldName: "SpecializationId", fieldLabel: "Chuyên môn", oldValue: "1", newValue: "2" },
    { fieldName: "Region", fieldLabel: "Khu vực", oldValue: null, newValue: "Miền Bắc" },
    { fieldName: "EffectiveFrom", fieldLabel: "Ngày bắt đầu hiệu lực", oldValue: null, newValue: "2026-08-25T00:00:00.000Z" },
    { fieldName: "EffectiveTo", fieldLabel: "Ngày kết thúc hiệu lực", oldValue: null, newValue: "2026-12-31T00:00:00.000Z" },
    { fieldName: "IsActive", fieldLabel: "Trạng thái", oldValue: null, newValue: "true" },
  ],
};

describe("EmployeeCapabilityHistoryPanel", () => {
  beforeEach(() => {
    mockViewportWidth = 1280;
  });

  const renderPanel = (state: Partial<IAuditHistoryState> = {}, onDismiss = jest.fn()): ReactTestRenderer => {
    let renderer!: ReactTestRenderer;
    const fullState: IAuditHistoryState = {
      isOpen: true,
      isLoading: false,
      errorMessage: null,
      entityTitle: "Nguyễn Văn An — Năng lực mạng",
      versions: mockVersions,
      ...state,
    };

    act(() => {
      renderer = create(
        <EmployeeCapabilityHistoryPanel state={fullState} onDismiss={onDismiss} />
      );
    });

    return renderer;
  };

  it("renders loading spinner when state is loading", () => {
    const renderer = renderPanel({ isLoading: true });
    expect(renderer.root.findByType(Spinner).props.label).toBe("Đang tải lịch sử thay đổi...");
  });

  it("renders error message bar when errorMessage is present", () => {
    const renderer = renderPanel({ errorMessage: "Lỗi kết nối máy chủ" });
    const messageBar = renderer.root.findByType(MessageBar);
    expect(messageBar.props.children).toBe("Lỗi kết nối máy chủ");
  });

  it("renders empty state message when versions array is empty", () => {
    const renderer = renderPanel({ versions: [] });
    const messageBar = renderer.root.findByType(MessageBar);
    expect(messageBar.props.children).toBe("Chưa có lịch sử thay đổi cho mục này.");
  });

  it("renders version cards with versionLabel, author, timestamp and diff values", () => {
    const renderer = renderPanel();
    const versionCard = renderer.root.findByProps({ "data-testid": "capability-audit-version-card" });
    expect(versionCard).toBeTruthy();

    // Assert rendered version badge text via actual children
    const versionBadges = renderer.root.findAll((node) => {
      const c = node.props?.children;
      return Array.isArray(c) && c.join("") === "Phiên bản 2.0";
    });
    expect(versionBadges).toHaveLength(1);

    expect(renderer.root.findAllByProps({ children: "Nguyễn Văn An" })).toHaveLength(1);
    expect(renderer.root.findAllByProps({ children: "26/08/2026 14:30" })).toHaveLength(1);

    const diffRows = renderer.root.findAllByProps({ "data-testid": "audit-diff-row" });
    expect(diffRows).toHaveLength(2);

    const beforeDiffs = renderer.root.findAllByProps({ "data-testid": "audit-diff-before" });
    const afterDiffs = renderer.root.findAllByProps({ "data-testid": "audit-diff-after" });
    expect(beforeDiffs).toHaveLength(2);
    expect(afterDiffs).toHaveLength(2);

    // Verifies translated status values
    expect(renderer.root.findAllByProps({ children: "Đang hoạt động" })).toHaveLength(1);
    expect(renderer.root.findAllByProps({ children: "Đã ngừng" })).toHaveLength(1);
  });

  it("preserves arbitrary date-prefixed non-date strings without truncation", () => {
    const datePrefixedVersion: IAuditVersionViewModel = {
      versionLabel: "3.0",
      created: new Date(2026, 7, 27, 10, 0),
      createdByName: "Lê Văn Cường",
      createdByEmail: "cuong.lv@ctin.vn",
      fields: {},
      changes: [
        {
          fieldName: "CustomNote",
          fieldLabel: "Ghi chú",
          oldValue: "2026-08-25 Network upgrade phase 1",
          newValue: "2026-08-26 Completed successfully",
        },
      ],
    };

    const renderer = renderPanel({ versions: [datePrefixedVersion] });

    // The entire date-prefixed non-date value must remain visible without truncation
    expect(
      renderer.root.findAllByProps({ children: "2026-08-25 Network upgrade phase 1" }),
    ).toHaveLength(1);
    expect(
      renderer.root.findAllByProps({ children: "2026-08-26 Completed successfully" }),
    ).toHaveLength(1);
  });

  it("preserves invalid full datetime strings unchanged without crashing or corrupting text", () => {
    const invalidDatetimeVersion: IAuditVersionViewModel = {
      versionLabel: "4.0",
      created: new Date(2026, 7, 28, 11, 0),
      createdByName: "Võ Thị Dung",
      createdByEmail: "dung.vt@ctin.vn",
      fields: {},
      changes: [
        {
          fieldName: "EffectiveFrom",
          fieldLabel: "Ngày bắt đầu",
          oldValue: "2026-08-25T99:99:99Z",
          newValue: "2026-08-25T24:00:00Z",
        },
      ],
    };

    const renderer = renderPanel({ versions: [invalidDatetimeVersion] });

    expect(
      renderer.root.findAllByProps({ children: "2026-08-25T99:99:99Z" }),
    ).toHaveLength(1);
    expect(
      renderer.root.findAllByProps({ children: "2026-08-25T24:00:00Z" }),
    ).toHaveLength(1);
  });

  it("handles expand and collapse for versions with more than 3 changes", () => {
    const renderer = renderPanel({ versions: [mockLongVersion] });

    // Initial state: only 3 changes shown
    let diffRows = renderer.root.findAllByProps({ "data-testid": "audit-diff-row" });
    expect(diffRows).toHaveLength(3);

    const toggleButton = renderer.root.findByType(DefaultButton);
    expect(toggleButton.props.text).toBe("Xem thêm (2)");
    expect(toggleButton.props["aria-expanded"]).toBe(false);

    // Click to expand
    act(() => {
      toggleButton.props.onClick();
    });

    diffRows = renderer.root.findAllByProps({ "data-testid": "audit-diff-row" });
    expect(diffRows).toHaveLength(5);
    expect(toggleButton.props.text).toBe("Thu gọn");
    expect(toggleButton.props["aria-expanded"]).toBe(true);

    // Click to collapse
    act(() => {
      toggleButton.props.onClick();
    });

    diffRows = renderer.root.findAllByProps({ "data-testid": "audit-diff-row" });
    expect(diffRows).toHaveLength(3);
    expect(toggleButton.props.text).toBe("Xem thêm (2)");
    expect(toggleButton.props["aria-expanded"]).toBe(false);
  });

  describe("Layout checkpoints (375px, 900px, 1280px)", () => {
    it("adapts layout for mobile (375px): stacks 'Trước'/'Sau' and uses min 44px button", () => {
      mockViewportWidth = 375;
      const renderer = renderPanel({ versions: [mockLongVersion] });

      const diffRow = renderer.root.findAllByProps({ "data-testid": "audit-diff-row" })[0];
      const diffContainer = diffRow.children[1] as any;
      expect(diffContainer.props.style.display).toBe("flex");
      expect(diffContainer.props.style.flexDirection).toBe("column");

      const toggleButton = renderer.root.findByType(DefaultButton);
      expect(toggleButton.props.styles.root.minHeight).toBe("44px");
    });

    it("adapts layout for tablet (900px): compares side-by-side in grid", () => {
      mockViewportWidth = 900;
      const renderer = renderPanel({ versions: [mockVersions[0]] });

      const diffRow = renderer.root.findAllByProps({ "data-testid": "audit-diff-row" })[0];
      const diffContainer = diffRow.children[1] as any;
      expect(diffContainer.props.style.display).toBe("grid");
      expect(diffContainer.props.style.gridTemplateColumns).toBe("1fr 1fr");
    });

    it("adapts layout for desktop (1280px): compares side-by-side in grid", () => {
      mockViewportWidth = 1280;
      const renderer = renderPanel({ versions: [mockVersions[0]] });

      const diffRow = renderer.root.findAllByProps({ "data-testid": "audit-diff-row" })[0];
      const diffContainer = diffRow.children[1] as any;
      expect(diffContainer.props.style.display).toBe("grid");
      expect(diffContainer.props.style.gridTemplateColumns).toBe("1fr 1fr");
    });
  });
});
