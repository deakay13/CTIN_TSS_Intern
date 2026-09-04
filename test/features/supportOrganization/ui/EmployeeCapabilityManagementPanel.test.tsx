import * as React from "react";
import { DefaultButton, Dropdown, MessageBar, PrimaryButton } from "@fluentui/react";
import { act, create, ReactTestRenderer } from "react-test-renderer";

import { DataTable, PaginationControls } from "@core/ui";
import { EmployeeCapabilityManagementPanel } from "@features/supportOrganization/ui/components/EmployeeCapabilityManagementPanel";
import { EmployeeCapabilityFormDialog } from "@features/supportOrganization/ui/components/EmployeeCapabilityFormDialog";
import type { IEmployeeCapabilitySnapshot } from "@features/supportOrganization/domain/models/EmployeeCapability";
import { MobileActionProvider, useMobileActions } from "@features/layout/dynamicActions";

let viewportWidth = 1440;
let registeredMobileActions: readonly { id: string; label: string; onInvoke: () => void | Promise<void> }[] = [];
let registeredMobileActionOwner: string | null = null;
jest.mock("@core/hooks", () => ({ useIsMobile: (breakpoint = 768) => viewportWidth <= breakpoint }));
jest.mock("@core/ui", () => {
  const React = require("react");
  const actual = jest.requireActual("@core/ui");
  return {
    ...actual,
    DataTable: (props: any) => React.createElement("data-table", props),
    PaginationControls: (props: any) => React.createElement("pagination-controls", props),
  };
});
jest.mock("@core/ui/AuditHistoryPanel", () => {
  const React = require("react");
  class AuditHistoryViewModel {
    public constructor(_service: unknown) {}
    public open = jest.fn(async () => undefined);
    public close = jest.fn();
  }
  return { AuditHistoryPanel: () => React.createElement("audit-history-panel"), AuditHistoryViewModel };
});
jest.mock("@core/audit/services/AuditService", () => ({ AuditService: class AuditService {} }));
jest.mock("@core/audit/repositories/mock/MockAuditRepository", () => ({ MockAuditRepository: class MockAuditRepository {} }));
jest.mock("@core/audit/repositories/sharepoint/SharePointAuditRepository", () => ({ SharePointAuditRepository: class SharePointAuditRepository {} }));
jest.mock("@core/ui/SidePanel", () => {
  const React = require("react");
  return {
    SidePanel: ({ isOpen, children }: { isOpen: boolean; children: React.ReactNode }) => isOpen
      ? React.createElement("side-panel", null, children)
      : null,
  };
});

const emptySnapshot: IEmployeeCapabilitySnapshot = {
  capabilities: [], employees: [], domains: [], specializations: [], projects: [],
};

const snapshot: IEmployeeCapabilitySnapshot = {
  ...emptySnapshot,
  domains: [{ id: 3, title: "Hạ tầng", isActive: true }],
  specializations: [{ id: 22, title: "Định tuyến mạng", code: "NETWORK-ROUTING", domainId: 3, isActive: true }],
  capabilities: [{
    id: 10,
    capabilityKey: "EMP:12|SP:NETWORK-ROUTING|RG:Miền Bắc|ROLE:Engineer|PRJ:ALL",
    employeeId: 12,
    employeeTitle: "Nguyễn Văn An",
    specializationId: 22,
    specializationTitle: "Định tuyến mạng",
    specializationCode: "NETWORK-ROUTING",
    domainId: 3,
    domainTitle: "Hạ tầng",
    region: "Miền Bắc",
    maxSupportLevel: "L2",
    capabilityRole: "Engineer",
    effectiveFrom: "2026-08-25T00:00:00.000Z",
    isActive: true,
  }],
};

const paginatedSnapshot: IEmployeeCapabilitySnapshot = {
  ...snapshot,
  capabilities: Array.from({ length: 11 }, (_, index) => ({
    ...snapshot.capabilities[0],
    id: index + 1,
    employeeId: index + 1,
    employeeTitle: `Nhân sự phân trang ${index + 1}`,
    capabilityKey: `EMP:${index + 1}|SP:NETWORK-ROUTING|RG:Miền Bắc|ROLE:Engineer|PRJ:ALL`,
  })),
};

const MobileActionProbe: React.FC = () => {
  const { state } = useMobileActions();
  registeredMobileActions = state.actions;
  registeredMobileActionOwner = state.activeOwnerKey;
  return null;
};

describe("EmployeeCapabilityManagementPanel", () => {
  const renderPanel = async (service: any): Promise<ReactTestRenderer> => {
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(React.createElement(EmployeeCapabilityManagementPanel, { service }));
      await Promise.resolve();
    });
    return renderer;
  };

  const renderPanelWithMobileActions = async (
    service: any,
    mobileActionOwnerKey?: string,
  ): Promise<ReactTestRenderer> => {
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(
        <MobileActionProvider>
          <EmployeeCapabilityManagementPanel
            service={service}
            mobileActionOwnerKey={mobileActionOwnerKey}
          />
          <MobileActionProbe />
        </MobileActionProvider>,
      );
      await Promise.resolve();
    });
    return renderer;
  };

  beforeEach(() => {
    viewportWidth = 1440;
    registeredMobileActions = [];
    registeredMobileActionOwner = null;
  });

  it("shows an empty state and primary create action after loading", async () => {
    const renderer = await renderPanel({ getSnapshot: jest.fn().mockResolvedValue(emptySnapshot) });

    expect(renderer.root.findByProps({ children: "Chưa có năng lực nào" })).toBeTruthy();
    expect(renderer.root.findByType(PrimaryButton).props.text).toBe("Thêm năng lực");
  });

  it("opens the capability dialog from the create action", async () => {
    const renderer = await renderPanel({ getSnapshot: jest.fn().mockResolvedValue(emptySnapshot) });

    act(() => renderer.root.findByType(PrimaryButton).props.onClick());

    expect(renderer.root.findByType(EmployeeCapabilityFormDialog).props.isOpen).toBe(true);
  });

  it("uses the paginated table on tablet/desktop and cards on mobile", async () => {
    const service = { getSnapshot: jest.fn().mockResolvedValue(snapshot) };
    const desktop = await renderPanel(service);
    expect(desktop.root.findByType(DataTable).props).toMatchObject({
      items: snapshot.capabilities,
      scrollMode: "page",
      showPagination: true,
      pageSize: 10,
    });

    viewportWidth = 900;
    const tablet = await renderPanel(service);
    expect(tablet.root.findByType(DataTable).props.items).toHaveLength(1);
    expect(tablet.root.findAllByType(Dropdown)).toHaveLength(2);

    viewportWidth = 390;
    const mobile = await renderPanel(service);
    expect(mobile.root.findAllByProps({ "data-testid": "employee-capability-card" }).length).toBeGreaterThan(0);
  });

  it("paginates mobile capability cards in groups of 10", async () => {
    viewportWidth = 390;
    const renderer = await renderPanel({ getSnapshot: jest.fn().mockResolvedValue(paginatedSnapshot) });

    const pagination = renderer.root.findByType(PaginationControls);
    expect(pagination.props).toMatchObject({
      currentPage: 1,
      totalPages: 2,
      pageSize: 10,
      totalItems: 11,
    });
    const findCapabilityCardElements = () => renderer.root.findAll((node) => (
      node.type === "div" && node.props["data-testid"] === "employee-capability-card"
    ));
    expect(findCapabilityCardElements()).toHaveLength(10);

    act(() => { pagination.props.onPageChange(2); });

    expect(renderer.root.findByType(PaginationControls).props.currentPage).toBe(2);
    expect(findCapabilityCardElements()).toHaveLength(1);
  });

  it("registers the mobile create action and opens the same dialog", async () => {
    viewportWidth = 390;
    const renderer = await renderPanelWithMobileActions({ getSnapshot: jest.fn().mockResolvedValue(emptySnapshot) });

    expect(registeredMobileActions).toHaveLength(1);
    expect(registeredMobileActions[0].id).toBe("adm:capabilities:create");
    expect(registeredMobileActions[0].label).toBe("Thêm năng lực");

    act(() => { void registeredMobileActions[0].onInvoke(); });

    expect(renderer.root.findByType(EmployeeCapabilityFormDialog).props.isOpen).toBe(true);
  });

  it("uses the workspace-specific mobile action owner when provided", async () => {
    viewportWidth = 390;
    await renderPanelWithMobileActions(
      { getSnapshot: jest.fn().mockResolvedValue(emptySnapshot) },
      "adm:teams:capabilities",
    );

    expect(registeredMobileActionOwner).toBe("adm:teams:capabilities");
  });

  it("keeps only the primary filters visible on desktop and opens advanced filters on demand", async () => {
    const renderer = await renderPanel({ getSnapshot: jest.fn().mockResolvedValue(snapshot) });

    expect(renderer.root.findAllByType(Dropdown)).toHaveLength(2);
    const trigger = renderer.root.findAllByType(DefaultButton).find((button) => button.props.text === "Bộ lọc nâng cao");
    expect(trigger).toBeTruthy();

    act(() => trigger?.props.onClick());

    expect(renderer.root.findAllByType(Dropdown)).toHaveLength(4);
  });

  it("shows one mobile filter trigger and exposes all filters in the panel", async () => {
    viewportWidth = 390;
    const renderer = await renderPanel({ getSnapshot: jest.fn().mockResolvedValue(snapshot) });

    expect(renderer.root.findAllByType(Dropdown)).toHaveLength(0);
    const trigger = renderer.root.findAllByType(DefaultButton).find((button) => button.props.text === "Bộ lọc");
    expect(trigger).toBeTruthy();

    act(() => trigger?.props.onClick());

    expect(renderer.root.findAllByType(Dropdown)).toHaveLength(4);
  });

  it("counts advanced filters and lets users remove an active filter chip", async () => {
    const renderer = await renderPanel({ getSnapshot: jest.fn().mockResolvedValue(snapshot) });
    const trigger = renderer.root.findAllByType(DefaultButton).find((button) => button.props.text === "Bộ lọc nâng cao");
    act(() => trigger?.props.onClick());

    const regionDropdown = renderer.root.findAllByType(Dropdown).find((dropdown) => dropdown.props.ariaLabel === "Lọc theo khu vực");
    expect(regionDropdown).toBeTruthy();
    act(() => regionDropdown?.props.onChange(undefined, { key: "Miền Bắc", text: "Miền Bắc" }));

    expect(renderer.root.findAllByType(DefaultButton).some((button) => button.props.text === "Bộ lọc nâng cao (1)")).toBe(true);
    const chip = renderer.root.findAllByType(DefaultButton).find((button) => button.props.text === "Khu vực: Miền Bắc");
    expect(chip).toBeTruthy();

    act(() => chip?.props.onClick());

    expect(renderer.root.findAllByType(DefaultButton).some((button) => button.props.text === "Bộ lọc nâng cao")).toBe(true);
  });

  it("keeps legacy role and project fields out of the matrix table and cards", async () => {
    const desktop = await renderPanel({ getSnapshot: jest.fn().mockResolvedValue(snapshot) });
    const columns = desktop.root.findByType(DataTable).props.columns;

    expect(columns.map((column: any) => column.title)).toEqual([
      "Nhân sự", "Lĩnh vực", "Chuyên môn", "Khu vực", "Hiệu lực", "Trạng thái", "Thao tác",
    ]);
    expect(columns.some((column: any) => column.title === "Vai trò" || column.title === "Dự án")).toBe(false);

    viewportWidth = 390;
    const mobile = await renderPanel({ getSnapshot: jest.fn().mockResolvedValue(snapshot) });
    const cardText = mobile.root.findByProps({ "data-testid": "employee-capability-card" }).children.join(" ");

    expect(cardText).not.toContain("Vai trò");
    expect(cardText).not.toContain("Dự án");
  });

  it("shows a retryable warning when save succeeds but refresh fails", async () => {
    const service = {
      getSnapshot: jest.fn()
        .mockResolvedValueOnce(snapshot)
        .mockRejectedValueOnce(new Error("Mất kết nối"))
        .mockResolvedValueOnce(snapshot),
      create: jest.fn().mockResolvedValue({ id: 11 }),
    };
    const renderer = await renderPanel(service);
    act(() => renderer.root.findByType(PrimaryButton).props.onClick());
    const form = renderer.root.findByType(EmployeeCapabilityFormDialog);

    let saved = false;
    await act(async () => {
      saved = await form.props.onSave({
        employeeId: 12,
        specializationId: 22,
        region: "Miền Bắc",
        maxSupportLevel: "L2",
        effectiveFrom: "2026-09-04T00:00:00.000Z",
        isActive: true,
      });
    });

    expect(saved).toBe(true);
    const refreshWarning = renderer.root.findAllByType(MessageBar)
      .find((bar) => bar.props.role === "status");
    const warningStack = React.Children.only(refreshWarning?.props.children) as React.ReactElement;
    const warningChildren = React.Children.toArray(warningStack.props.children) as React.ReactElement[];
    const warningText = warningChildren[0];
    expect(warningText.props.children).toContain("Đã lưu năng lực nhưng chưa thể làm mới dữ liệu");

    const retry = warningChildren[1];
    expect(retry.props.text).toBe("Thử tải lại");
    await act(async () => retry.props.onClick());

    expect(service.getSnapshot).toHaveBeenCalledTimes(3);
    expect(service.create).toHaveBeenCalledTimes(1);
  });
});
