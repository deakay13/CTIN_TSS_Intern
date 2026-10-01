import * as React from "react";
import { act, create, ReactTestRenderer } from "react-test-renderer";

let currentViewportWidth = 1200;
jest.mock("@core/hooks", () => ({
  useIsMobile: (breakpoint = 768) => currentViewportWidth <= breakpoint,
}));

jest.mock("@features/layout/dynamicActions", () => ({
  useRegisterMobileActions: jest.fn(),
}));

jest.mock("@core/ui/Toast", () => ({
  useToast: () => ({
    success: jest.fn(),
    error: jest.fn(),
    warning: jest.fn(),
    info: jest.fn(),
  }),
}));

jest.mock("@fluentui/react/lib/Icon", () => ({
  Icon: (props: { iconName: string; className?: string }) =>
    React.createElement("i", { "data-icon": props.iconName, className: props.className }),
}));

jest.mock("@core/ui/buttons", () => ({
  ActionButton: (props: any) =>
    React.createElement("button", { "data-action": props.label, ...props }, props.label),
}));

jest.mock("@core/ui/SearchBox", () => ({
  SearchBox: (props: { placeholder: string; value: string; onChange: (v: string) => void }) =>
    React.createElement("input", {
      "data-testid": "sla-search-box",
      placeholder: props.placeholder,
      value: props.value,
      onChange: (e: any) => props.onChange(e.target.value),
    }),
}));

jest.mock("@core/ui/fields", () => ({
  ConfirmDialog: (props: any) =>
    props.open ? React.createElement("div", { "data-component": "confirm-dialog" }) : null,
  DropdownField: (props: { value: string; options: any[]; onChange: (v: string) => void }) =>
    React.createElement("select", {
      "data-testid": "sla-severity-filter",
      value: props.value,
      onChange: (e: any) => props.onChange(e.target.value),
    }, props.options.map((opt: any) =>
      React.createElement("option", { key: opt.value, value: opt.value }, opt.label)
    )),
}));

jest.mock("@core/ui/pagination", () => ({
  usePagination: (items: any[], pageSize = 10) => ({
    paginatedItems: items.slice(0, pageSize),
    currentPage: 1,
    totalPages: Math.max(1, Math.ceil(items.length / pageSize)),
    pageSize,
    setCurrentPage: jest.fn(),
    setPageSize: jest.fn(),
  }),
  PaginationControls: (props: any) =>
    React.createElement("div", {
      "data-component": "pagination-controls",
      "data-total-items": props.totalItems,
      "data-total-pages": props.totalPages,
      "data-unit": props.unit,
      "data-current-page": props.currentPage,
    }),
}));

jest.mock("@features/supportSla/components/SlaOverflowActions", () => ({
  SlaOverflowActions: (props: any) =>
    React.createElement("div", { "data-component": "overflow-actions", "aria-label": props.ariaLabel }),
}));

jest.mock("@features/supportSla/components/forms", () => ({
  SlaMappingFlow: (props: any) =>
    props.open ? React.createElement("div", { "data-component": "mapping-flow" }) : null,
}));

import { SlaMappingsSection } from "@features/supportSla/components/sections/SlaMappingsSection";
import type { ISlaProjectSlaMapping } from "@features/supportSla/models/ISlaMapping";
import type { ISlaProjectOption } from "@features/supportSla/models/ISlaProjectCatalog";
import type { ISlaPolicyAdministrationRecord } from "@features/supportSla/models/ISlaPolicyAdministration";
import type { SlaAdministrationVM } from "@features/supportSla/components/SlaAdministrationUiTypes";

const mockPolicies: readonly ISlaPolicyAdministrationRecord[] = [
  {
    id: 1,
    code: "MBF-HTKT",
    name: "SLA Hạ tầng mạng",
    severity: "HTKT",
    calendarType: "AlwaysOn",
    responseMinutes: 30,
    effectiveFrom: "2026-01-01T00:00:00.000Z",
    revisionLabel: "1.0",
    version: 1,
    status: "Published",
  },
  {
    id: 2,
    code: "MBF-BTHT",
    name: "SLA Bảo trì",
    severity: "BTHT",
    calendarType: "AlwaysOn",
    responseMinutes: 60,
    effectiveFrom: "2026-01-01T00:00:00.000Z",
    revisionLabel: "1.0",
    version: 1,
    status: "Published",
  },
];

const mockProjects: readonly ISlaProjectOption[] = [
  {
    id: 101,
    code: "DA-HTKT-001",
    name: "Dự án triển khai hạ tầng mạng",
    customerId: 1,
    customerCode: "ABC",
    customerName: "CÔNG TY CỔ PHẦN ABC",
  },
  {
    id: 102,
    code: "DA-BTHT-002",
    name: "Dự án bảo trì hệ thống",
    customerId: 1,
    customerCode: "ABC",
    customerName: "CÔNG TY CỔ PHẦN ABC",
  },
  {
    id: 103,
    code: "DA-XYZ-001",
    name: "Dự án chuyển đổi số",
    customerId: 2,
    customerCode: "XYZ",
    customerName: "TỔNG CÔNG TY XYZ",
  },
  {
    id: 104,
    code: "DA-DEF-001",
    name: "Dự án ngân hàng số",
    customerId: undefined,
    customerCode: "DEF",
    customerName: "NGÂN HÀNG THƯƠNG MẠI DEF",
  },
  {
    id: 105,
    code: "DA-ANON-001",
    name: "Dự án nội bộ không rõ",
    customerId: undefined,
    customerCode: undefined,
    customerName: undefined,
  },
];

const mockMappings: readonly ISlaProjectSlaMapping[] = [
  { id: 1, projectId: 101, slaDefinitionId: 1, severity: "HTKT", priority: 100, effectiveFrom: "2026-09-04" },
  { id: 2, projectId: 102, slaDefinitionId: 1, severity: "HTKT", priority: 80, effectiveFrom: "2026-09-04" },
  { id: 3, projectId: 103, slaDefinitionId: 2, severity: "BTHT", priority: 50, effectiveFrom: "2026-09-04" },
  { id: 4, projectId: 104, slaDefinitionId: 1, severity: "HTKT", priority: 70, effectiveFrom: "2026-09-04" },
  { id: 5, projectId: 105, slaDefinitionId: 2, severity: "BTHT", priority: 30, effectiveFrom: "2026-09-04" },
  { id: 6, projectId: 999, slaDefinitionId: 1, severity: "HTKT", priority: 10, effectiveFrom: "2026-09-04" },
];

function createMockVm(overrides?: Partial<SlaAdministrationVM>): SlaAdministrationVM {
  return {
    mappings: mockMappings,
    projects: mockProjects,
    policies: mockPolicies,
    mappingLinkProjections: [
      { mappingId: 1, status: "Active", effectiveFrom: "2026-09-04", effectiveTo: "2099-01-01" },
      { mappingId: 2, status: "OutsideProjectPeriod", effectiveFrom: "2026-09-04", issue: "Liên kết nằm ngoài thời hạn phục vụ của dự án." },
      { mappingId: 3, status: "Active", effectiveFrom: "2026-09-04" },
      { mappingId: 4, status: "Active", effectiveFrom: "2026-09-04" },
      { mappingId: 5, status: "Active", effectiveFrom: "2026-09-04" },
      { mappingId: 6, status: "ConfigurationError", effectiveFrom: "2026-09-04" },
    ],
    canManageMapping: true,
    isSynchronizingMappings: false,
    saveMapping: jest.fn().mockResolvedValue(true),
    synchronizeMappings: jest.fn().mockResolvedValue({ total: 6, active: 4, expired: 0, failed: 2 }),
    ...overrides,
  } as unknown as SlaAdministrationVM;
}

describe("SlaCustomerMappingTree & SlaMappingsSection", () => {
  beforeEach(() => {
    currentViewportWidth = 1200; // Desktop default
  });

  it("1. Groups projects correctly by customerId and customerCode", () => {
    const vm = createMockVm();
    let renderer: ReactTestRenderer;
    act(() => {
      renderer = create(<SlaMappingsSection vm={vm} />);
    });

    const root = renderer!.root;
    // Tìm các customer row
    const customerNames = root.findAllByProps({ className: "customerName" }).map((el) => el.children[0]);
    // CÔNG TY CỔ PHẦN ABC (id: 1), NGÂN HÀNG THƯƠNG MẠI DEF (code: DEF), TỔNG CÔNG TY XYZ (id: 2), Chưa xác định khách hàng (projectId 105 & 999)
    expect(customerNames).toContain("CÔNG TY CỔ PHẦN ABC");
    expect(customerNames).toContain("NGÂN HÀNG THƯƠNG MẠI DEF");
    expect(customerNames).toContain("TỔNG CÔNG TY XYZ");
    expect(customerNames).toContain("Chưa xác định khách hàng");
  });

  it("2. Customer row displays customer name and linked project count", () => {
    const vm = createMockVm();
    let renderer: ReactTestRenderer;
    act(() => {
      renderer = create(<SlaMappingsSection vm={vm} />);
    });

    const root = renderer!.root;
    const subLabels = root.findAllByProps({ className: "customerSub" }).map((el) => {
      return el.children.join("");
    });
    // ABC có 2 dự án (101, 102)
    expect(subLabels.some((s) => s.includes("2 dự án liên kết"))).toBe(true);
    // XYZ có 1 dự án (103)
    expect(subLabels.some((s) => s.includes("1 dự án liên kết"))).toBe(true);
  });

  it("3. Projects are hidden by default when customer groups are collapsed", () => {
    const vm = createMockVm();
    let renderer: ReactTestRenderer;
    act(() => {
      renderer = create(<SlaMappingsSection vm={vm} />);
    });

    const root = renderer!.root;
    // Mặc định đóng -> không có project row nào được render
    const projectRows = root.findAllByProps({ className: "treeProjectRow" });
    expect(projectRows.length).toBe(0);
  });

  it("4. Clicking chevron expands and collapses the customer group with aria-expanded", () => {
    const vm = createMockVm();
    let renderer: ReactTestRenderer;
    act(() => {
      renderer = create(<SlaMappingsSection vm={vm} />);
    });

    const root = renderer!.root;
    const chevronBtns = root.findAllByProps({ className: "treeChevronBtn" });
    expect(chevronBtns.length).toBeGreaterThan(0);

    // Ban đầu aria-expanded = false
    expect(chevronBtns[0].props["aria-expanded"]).toBe(false);

    // Click chevron đầu tiên để mở
    act(() => {
      chevronBtns[0].props.onClick();
    });

    // Sau khi click: aria-expanded = true
    const updatedChevrons = root.findAllByProps({ className: "treeChevronBtn" });
    expect(updatedChevrons[0].props["aria-expanded"]).toBe(true);

    // Đã có project rows xuất hiện
    const projectRows = root.findAllByProps({ className: "treeProjectRow" });
    expect(projectRows.length).toBeGreaterThan(0);

    // Click lần nữa để đóng
    act(() => {
      updatedChevrons[0].props.onClick();
    });

    const closedChevrons = root.findAllByProps({ className: "treeChevronBtn" });
    expect(closedChevrons[0].props["aria-expanded"]).toBe(false);
    expect(root.findAllByProps({ className: "treeProjectRow" }).length).toBe(0);
  });

  it("formats project-link effective dates as Vietnamese dates", () => {
    const vm = createMockVm({
      mappings: [{
        ...mockMappings[0],
        effectiveFrom: "2026-09-24",
        effectiveTo: "2029-01-31",
      }],
      mappingLinkProjections: [{
        mappingId: 1,
        status: "Active",
        effectiveFrom: "2026-09-24",
        effectiveTo: "2029-01-31",
      }],
    });
    let renderer: ReactTestRenderer;
    act(() => {
      renderer = create(<SlaMappingsSection vm={vm} />);
    });

    const root = renderer!.root;
    act(() => {
      root.findAllByProps({ className: "treeChevronBtn" })[0].props.onClick();
    });

    const renderedText = root.findAll((element) => typeof element.children[0] === "string")
      .map((element) => element.children.join(""))
      .join(" ");
    expect(renderedText).toContain("24/09/2026");
    expect(renderedText).toContain("31/01/2029");
    expect(renderedText).not.toContain("2026-09-24");
    expect(renderedText).not.toContain("2029-01-31");
  });

  it("5. Does NOT render any checkbox in table header, customer rows, or project rows", () => {
    const vm = createMockVm();
    let renderer: ReactTestRenderer;
    act(() => {
      renderer = create(<SlaMappingsSection vm={vm} />);
    });

    const root = renderer!.root;
    // Mở một nhóm để có project row
    const chevronBtns = root.findAllByProps({ className: "treeChevronBtn" });
    act(() => {
      chevronBtns[0].props.onClick();
    });

    const checkboxes = root.findAll((el) => el.type === "input" && el.props.type === "checkbox");
    expect(checkboxes.length).toBe(0);
  });

  it("6. Searching by customer name displays customer with all matching severity projects", () => {
    const vm = createMockVm();
    let renderer: ReactTestRenderer;
    act(() => {
      renderer = create(<SlaMappingsSection vm={vm} />);
    });

    const root = renderer!.root;
    const searchInput = root.findByProps({ "data-testid": "sla-search-box" });

    // Tìm "ABC"
    act(() => {
      searchInput.props.onChange({ target: { value: "ABC" } });
    });

    // Chỉ có khách hàng ABC hiển thị
    const customerNames = root.findAllByProps({ className: "customerName" }).map((el) => el.children[0]);
    expect(customerNames).toEqual(["CÔNG TY CỔ PHẦN ABC"]);

    // Nhóm tự động mở và hiển thị cả 2 dự án của ABC
    const projectRows = root.findAllByProps({ className: "treeProjectRow" });
    expect(projectRows.length).toBe(2);
  });

  it("7. Searching by project code or name shows only matched projects and auto-expands", () => {
    const vm = createMockVm();
    let renderer: ReactTestRenderer;
    act(() => {
      renderer = create(<SlaMappingsSection vm={vm} />);
    });

    const root = renderer!.root;
    const searchInput = root.findByProps({ "data-testid": "sla-search-box" });

    // Tìm mã dự án "DA-HTKT-001" (thuộc ABC nhưng chỉ 1 dự án khớp)
    act(() => {
      searchInput.props.onChange({ target: { value: "DA-HTKT-001" } });
    });

    const customerNames = root.findAllByProps({ className: "customerName" }).map((el) => el.children[0]);
    expect(customerNames).toEqual(["CÔNG TY CỔ PHẦN ABC"]);

    // Chỉ có 1 dự án khớp được hiển thị
    const projectRows = root.findAllByProps({ className: "treeProjectRow" });
    expect(projectRows.length).toBe(1);
    expect(root.findAllByProps({ className: "projectCode" })).toHaveLength(0);
  });

  it("8. Severity filter works and filters projects accordingly", () => {
    const vm = createMockVm();
    let renderer: ReactTestRenderer;
    act(() => {
      renderer = create(<SlaMappingsSection vm={vm} />);
    });

    const root = renderer!.root;
    const severitySelect = root.findByProps({ "data-testid": "sla-severity-filter" });

    // Lọc theo BTHT (chỉ có dự án 103 và 105)
    act(() => {
      severitySelect.props.onChange({ target: { value: "BTHT" } });
    });

    const customerNames = root.findAllByProps({ className: "customerName" }).map((el) => el.children[0]);
    // ABC chỉ có HTKT nên không xuất hiện khi lọc BTHT
    expect(customerNames).not.toContain("CÔNG TY CỔ PHẦN ABC");
    expect(customerNames).toContain("TỔNG CÔNG TY XYZ");
  });

  it("9. Unidentified customer group retains mappings with missing customer data", () => {
    const vm = createMockVm();
    let renderer: ReactTestRenderer;
    act(() => {
      renderer = create(<SlaMappingsSection vm={vm} />);
    });

    const root = renderer!.root;
    // Tìm nhóm "Chưa xác định khách hàng"
    const customerNames = root.findAllByProps({ className: "customerName" }).map((el) => el.children[0]);
    expect(customerNames).toContain("Chưa xác định khách hàng");

    // Nhóm này chứa mapping 5 (projectId 105 ko có customer) và mapping 6 (projectId 999 ko tồn tại trong projects)
    const subLabels = root.findAllByProps({ className: "customerSub" }).map((el) => el.children.join(""));
    // Có 2 dự án chưa xác định khách hàng
    expect(subLabels.some((s) => s.includes("2 dự án liên kết"))).toBe(true);
  });

  it("10. Edit action menu respects RBAC vm.canManageMapping", () => {
    // Trường hợp có quyền: vm.canManageMapping = true
    const vmWithPermission = createMockVm({ canManageMapping: true });
    let renderer: ReactTestRenderer;
    act(() => {
      renderer = create(<SlaMappingsSection vm={vmWithPermission} />);
    });
    const root = renderer!.root;
    // Mở nhóm đầu tiên
    act(() => {
      root.findAllByProps({ className: "treeChevronBtn" })[0].props.onClick();
    });
    expect(root.findAllByProps({ "data-component": "overflow-actions" }).length).toBeGreaterThan(0);

    // Trường hợp không có quyền: vm.canManageMapping = false
    const vmWithoutPermission = createMockVm({ canManageMapping: false });
    let rendererReadonly: ReactTestRenderer;
    act(() => {
      rendererReadonly = create(<SlaMappingsSection vm={vmWithoutPermission} />);
    });
    const rootReadonly = rendererReadonly!.root;
    act(() => {
      rootReadonly.findAllByProps({ className: "treeChevronBtn" })[0].props.onClick();
    });
    expect(rootReadonly.findAllByProps({ "data-component": "overflow-actions" }).length).toBe(0);
    expect(rootReadonly.findAllByProps({ title: "Bạn chỉ có quyền xem" }).length).toBeGreaterThan(0);
  });

  it("11. Responsive layout checkpoints: desktop (>=1025px), tablet (769-1024px), mobile (<=768px)", () => {
    const vm = createMockVm();

    // Desktop: >=1025px
    currentViewportWidth = 1280;
    let desktopRenderer: ReactTestRenderer;
    act(() => {
      desktopRenderer = create(<SlaMappingsSection vm={vm} />);
    });
    // Table với 8 cột (có các cột Mức độ ưu tiên, Hiệu lực từ, Hiệu lực đến)
    const thsDesktop = desktopRenderer!.root.findAll((el) => el.type === "th");
    expect(thsDesktop.length).toBe(8);

    // Tablet: 769 - 1024px (compact)
    currentViewportWidth = 900;
    let tabletRenderer: ReactTestRenderer;
    act(() => {
      tabletRenderer = create(<SlaMappingsSection vm={vm} />);
    });
    const thsTablet = tabletRenderer!.root.findAll((el) => el.type === "th");
    // Compact table: 5 cột quan trọng
    expect(thsTablet.length).toBe(5);

    // Mobile: <= 768px
    currentViewportWidth = 400;
    let mobileRenderer: ReactTestRenderer;
    act(() => {
      mobileRenderer = create(<SlaMappingsSection vm={vm} />);
    });
    // Trên mobile: không có table, mà là accordion với mobile card list
    expect(mobileRenderer!.root.findAll((el) => el.type === "table").length).toBe(0);
    const mobileHeaders = mobileRenderer!.root.findAllByProps({ className: "treeMobileCustomerHeader" });
    expect(mobileHeaders.length).toBeGreaterThan(0);

    // Click mở 1 accordion trên mobile
    act(() => {
      mobileHeaders[0].props.onClick();
    });
    const mobileCardsWrap = mobileRenderer!.root.findAllByProps({ className: "treeMobileCardsWrap" });
    expect(mobileCardsWrap.length).toBe(1);
  });

  it("does not expose a project ID when the project display metadata is unavailable", () => {
    const vm = createMockVm();
    let renderer: ReactTestRenderer;
    act(() => {
      renderer = create(<SlaMappingsSection vm={vm} />);
    });

    const root = renderer!.root;
    const unidentifiedGroup = root.findAllByProps({ className: "treeChevronBtn" })
      .find((button) => button.props["aria-label"].includes("Chưa xác định khách hàng"));
    expect(unidentifiedGroup).toBeDefined();

    act(() => {
      unidentifiedGroup!.props.onClick();
    });

    const renderedText = root.findAll((element) => typeof element.children[0] === "string")
      .map((element) => element.children.join(""))
      .join(" ");
    expect(renderedText).not.toContain("Dự án #999");
  });

  it("labels a link outside the project period without the reason note", () => {
    const vm = createMockVm();
    let renderer: ReactTestRenderer;
    act(() => {
      renderer = create(<SlaMappingsSection vm={vm} />);
    });

    const root = renderer!.root;
    act(() => {
      root.findAllByProps({ className: "treeChevronBtn" })[0].props.onClick();
    });

    const renderedText = root.findAll((element) => typeof element.children[0] === "string")
      .map((element) => element.children.join(""))
      .join(" ");
    expect(renderedText).toContain("Ngoài thời hạn dự án");
    expect(renderedText).not.toContain("Liên kết nằm ngoài thời hạn phục vụ của dự án.");
  });
});
