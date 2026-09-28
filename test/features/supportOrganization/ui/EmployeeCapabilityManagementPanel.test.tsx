import * as React from "react";
import { DefaultButton, Dropdown, MessageBar, PrimaryButton } from "@fluentui/react";
import { act, create, ReactTestRenderer } from "react-test-renderer";

import { DataTable, PaginationControls, ModalPrimaryButton } from "@core/ui";
import { EmployeeCapabilityManagementPanel } from "@features/supportOrganization/ui/components/EmployeeCapabilityManagementPanel";
import { EmployeeCapabilityFormDialog } from "@features/supportOrganization/ui/components/EmployeeCapabilityFormDialog";
import { EmployeeCapabilityImportDialog } from "@features/supportOrganization/ui/components/EmployeeCapabilityImportDialog";
import type { IEmployeeCapabilitySnapshot } from "@features/supportOrganization/domain/models/EmployeeCapability";
import { MobileActionProvider, useMobileActions } from "@features/layout/dynamicActions";

jest.mock("file-saver", () => ({ saveAs: jest.fn() }));
jest.mock("@core/ui/Toast", () => ({
  useToast: () => ({ success: jest.fn(), error: jest.fn() }),
}));

let viewportWidth = 1440;
let registeredMobileActions: readonly { id: string; label: string; onInvoke: () => void | Promise<void> }[] = [];
let registeredMobileActionOwner: string | null = null;

const resolveStyleProperty = (style: any, prop: string): any => {
  if (!style) return undefined;
  if (Array.isArray(style)) {
    for (let i = style.length - 1; i >= 0; i--) {
      const val = resolveStyleProperty(style[i], prop);
      if (val !== undefined) return val;
    }
    return undefined;
  }
  if (typeof style === "object") {
    return style[prop];
  }
  return undefined;
};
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
jest.mock("@features/supportOrganization/ui/components/EmployeeCapabilityHistoryPanel", () => {
  const React = require("react");
  return {
    EmployeeCapabilityHistoryPanel: (props: any) =>
      props.state?.isOpen ? React.createElement("employee-capability-history-panel", props) : null,
  };
});
jest.mock("@core/audit/services/AuditService", () => ({ AuditService: class AuditService {} }));
jest.mock("@core/audit/repositories/mock/MockAuditRepository", () => ({ MockAuditRepository: class MockAuditRepository {} }));
jest.mock("@core/audit/repositories/sharepoint/SharePointAuditRepository", () => ({ SharePointAuditRepository: class SharePointAuditRepository {} }));
jest.mock("@core/ui/SidePanel", () => {
  const React = require("react");
  return {
    SidePanel: ({ isOpen, children, footer }: { isOpen: boolean; children: React.ReactNode; footer?: React.ReactNode }) => isOpen
      ? React.createElement("side-panel", null, children, footer)
      : null,
  };
});

const emptySnapshot: IEmployeeCapabilitySnapshot = {
  capabilities: [], employees: [], domains: [], specializations: [], projects: [],
};

const snapshot: IEmployeeCapabilitySnapshot = {
  ...emptySnapshot,
  employees: [{ id: 12, title: "Nguyễn Văn An", isActive: true }],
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

  it("shows Excel actions in the toolbar and opens the import preview", async () => {
    const renderer = await renderPanel({ getSnapshot: jest.fn().mockResolvedValue(snapshot) });
    const buttons = renderer.root.findAllByType(DefaultButton);
    const importButton = buttons.find((button) => button.props.text === "Nhập Excel");

    expect(buttons.some((button) => button.props.text === "Tải file mẫu")).toBe(true);
    expect(importButton?.props.styles.root.backgroundColor).toBe("#107c41");
    act(() => importButton?.props.onClick());
    expect(renderer.root.findByType(EmployeeCapabilityImportDialog).props.isOpen).toBe(true);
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
      "Nhân sự", "Lĩnh vực", "Chuyên môn", "Công nghệ", "Khu vực", "Hiệu lực", "Trạng thái", "Thao tác",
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

  it("guards against duplicate submission while save is pending with unresolved promise", async () => {
    let resolveSave!: (value: any) => void;
    const pendingPromise = new Promise((resolve) => {
      resolveSave = resolve;
    });
    const service = {
      getSnapshot: jest.fn().mockResolvedValue(snapshot),
      create: jest.fn().mockReturnValue(pendingPromise),
    };

    const renderer = await renderPanel(service);
    act(() => renderer.root.findByType(PrimaryButton).props.onClick());
    const form = renderer.root.findByType(EmployeeCapabilityFormDialog);

    const draft = {
      employeeId: 12,
      specializationId: 22,
      region: "Miền Bắc" as const,
      maxSupportLevel: "L2" as const,
      effectiveFrom: "2026-09-04T00:00:00.000Z",
      isActive: true,
    };

    // First submission starts
    let savePromise1!: Promise<boolean>;
    act(() => {
      savePromise1 = form.props.onSave(draft);
    });

    // Verify dialog is immediately in saving state
    expect(renderer.root.findByType(EmployeeCapabilityFormDialog).props.isSaving).toBe(true);

    // Concurrent second submission is blocked
    let savePromise2!: Promise<boolean>;
    act(() => {
      savePromise2 = form.props.onSave(draft);
    });
    const secondSaved = await savePromise2;
    expect(secondSaved).toBe(false);
    expect(service.create).toHaveBeenCalledTimes(1);

    // Resolve initial save
    await act(async () => {
      resolveSave({ id: 100 });
      await savePromise1;
    });

    expect(await savePromise1).toBe(true);
    expect(renderer.root.findByType(EmployeeCapabilityFormDialog).props.isSaving).toBe(false);
  });

  it("guards against duplicate submission while batch create is pending with unresolved createMany promise and allows retry after failure", async () => {
    let resolveBatch!: (value: any) => void;
    let rejectBatch!: (reason?: any) => void;
    let pendingBatchPromise = new Promise((resolve, reject) => {
      resolveBatch = resolve;
      rejectBatch = reject;
    });
    const service = {
      getSnapshot: jest.fn().mockResolvedValue(snapshot),
      createMany: jest.fn().mockImplementation(() => pendingBatchPromise),
    };

    const renderer = await renderPanel(service);
    act(() => renderer.root.findByType(PrimaryButton).props.onClick());
    const form = renderer.root.findByType(EmployeeCapabilityFormDialog);
    expect(form.props.onSaveBatch).toBeDefined();

    const batchDraft = {
      employeeId: 12,
      rows: [{ domainId: 3, specializationId: 22, maxSupportLevel: "L1" as const }],
      region: "Miền Bắc" as const,
      effectiveFrom: "2026-09-04T00:00:00.000Z",
      isActive: true,
    };

    // First batch submission starts
    let batchPromise1!: Promise<boolean>;
    act(() => {
      batchPromise1 = form.props.onSaveBatch!(batchDraft);
    });

    // Verify dialog and actual submit button are immediately in saving/loading/disabled state
    expect(renderer.root.findByType(EmployeeCapabilityFormDialog).props.isSaving).toBe(true);
    const submitButtonPending = renderer.root.findByType(ModalPrimaryButton);
    expect(submitButtonPending.props.loading).toBe(true);
    expect(submitButtonPending.props.disabled).toBe(true);

    // Duplicate batch submission is blocked while pending
    let batchPromise2!: Promise<boolean>;
    act(() => {
      batchPromise2 = form.props.onSaveBatch!(batchDraft);
    });
    const secondBatchSaved = await batchPromise2;
    expect(secondBatchSaved).toBe(false);
    expect(service.createMany).toHaveBeenCalledTimes(1);

    // Reject initial batch save to test failure reset & retry
    await act(async () => {
      rejectBatch(new Error("Lỗi lưu hàng loạt"));
      await batchPromise1;
    });

    expect(await batchPromise1).toBe(false);
    // After rejection, isSaving is reset to false and submit button resets to enabled
    expect(renderer.root.findByType(EmployeeCapabilityFormDialog).props.isSaving).toBe(false);
    const submitButtonAfterFail = renderer.root.findByType(ModalPrimaryButton);
    expect(submitButtonAfterFail.props.loading).toBe(false);
    expect(submitButtonAfterFail.props.disabled).toBe(false);

    // User can retry after failure
    pendingBatchPromise = Promise.resolve({ count: 1 });
    let retryPromise!: Promise<boolean>;
    act(() => {
      retryPromise = renderer.root.findByType(EmployeeCapabilityFormDialog).props.onSaveBatch!(batchDraft);
    });
    expect(renderer.root.findByType(EmployeeCapabilityFormDialog).props.isSaving).toBe(true);
    const submitButtonRetrying = renderer.root.findByType(ModalPrimaryButton);
    expect(submitButtonRetrying.props.loading).toBe(true);
    expect(submitButtonRetrying.props.disabled).toBe(true);

    await act(async () => {
      await retryPromise;
    });
    expect(await retryPromise).toBe(true);
    expect(service.createMany).toHaveBeenCalledTimes(2);
    expect(renderer.root.findByType(EmployeeCapabilityFormDialog).props.isSaving).toBe(false);
    const submitButtonAfterSuccess = renderer.root.findByType(ModalPrimaryButton);
    expect(submitButtonAfterSuccess.props.loading).toBe(false);
    expect(submitButtonAfterSuccess.props.disabled).toBe(false);
  });

  it("aligns table presentation to TssEmployeeListPanel: employee ContactList icon, sticky right actions, and status badge palette", async () => {
    const desktop = await renderPanel({ getSnapshot: jest.fn().mockResolvedValue(snapshot) });
    const table = desktop.root.findByType(DataTable);
    const columns = table.props.columns;

    // Sticky right actions column with approved 'Thao tác' label
    const actionsCol = columns.find((c: any) => c.id === "actions");
    expect(actionsCol).toBeDefined();
    expect(actionsCol.title).toBe("Thao tác");
    expect(actionsCol.sticky).toBe("right");

    // Employee column with ContactList icon & typography
    const employeeCol = columns.find((c: any) => c.id === "employee");
    expect(employeeCol).toBeDefined();
    expect(employeeCol.title).toBe("Nhân sự");
    const renderedEmployee = employeeCol.render(snapshot.capabilities[0]);
    expect(renderedEmployee.props.children).toBeDefined();

    // Status badge has palette and 'Hoạt động' label
    const statusCol = columns.find((c: any) => c.id === "status");
    expect(statusCol).toBeDefined();
    const renderedStatus = statusCol.render(snapshot.capabilities[0]);
    expect(renderedStatus.props["aria-label"]).toBe("Trạng thái: Hoạt động");
  });

  it("removes visible labels on main toolbar while retaining ariaLabel and SidePanel labels", async () => {
    const renderer = await renderPanel({ getSnapshot: jest.fn().mockResolvedValue(snapshot) });

    // Assert main toolbar has NO visible <label> tags before SidePanel opens
    const labelsBeforePanelOpens = renderer.root.findAll((node) => node.type === "label");
    expect(labelsBeforePanelOpens).toHaveLength(0);

    // Main toolbar SearchBox has no preceding <label> tag, has ariaLabel
    const searchBox = renderer.root.findByProps({ ariaLabel: "Tìm kiếm ma trận năng lực" });
    expect(searchBox).toBeDefined();

    // Advanced trigger has #cbd5e1 border
    const trigger = renderer.root.findAllByType(DefaultButton).find((btn) => btn.props.text === "Bộ lọc nâng cao");
    expect(trigger).toBeDefined();
    expect(trigger?.props.styles.root.borderColor).toBe("#cbd5e1");

    // Inside SidePanel, dropdowns have visible labels
    act(() => trigger?.props.onClick());
    const labelsAfterPanelOpens = renderer.root.findAll((node) => node.type === "label");
    expect(labelsAfterPanelOpens.length).toBeGreaterThan(0);
    const labelTexts = labelsAfterPanelOpens.map((l) => l.props.children);
    expect(labelTexts).toContain("Khu vực");
    expect(labelTexts).toContain("Trạng thái");
  });

  describe("Layout checkpoints (375px, 900px, 1280px)", () => {
    it("checkpoint at 375px (mobile): renders card layout with min 44px action buttons", async () => {
      viewportWidth = 375;
      const renderer = await renderPanel({ getSnapshot: jest.fn().mockResolvedValue(snapshot) });

      const cards = renderer.root.findAllByProps({ "data-testid": "employee-capability-card" });
      expect(cards.length).toBeGreaterThan(0);

      // Edit and status buttons on mobile have min 44px touch targets
      const editButton = cards[0].findAllByType(DefaultButton).find((b) => b.props.text === "Sửa");
      expect(resolveStyleProperty(editButton?.props.styles.root, "minHeight")).toBe("44px");
      expect(resolveStyleProperty(editButton?.props.styles.root, "height")).toBe("44px");

      const statusButton = cards[0].findAllByType(DefaultButton).find((b) => b.props.text === "Ngừng hoạt động");
      expect(resolveStyleProperty(statusButton?.props.styles.root, "minHeight")).toBe("44px");
      expect(resolveStyleProperty(statusButton?.props.styles.root, "height")).toBe("44px");

      const importButton = renderer.root.findAllByType(DefaultButton).find((button) => button.props.text === "Nhập Excel");
      expect(resolveStyleProperty(importButton?.props.styles.root, "minHeight")).toBe("44px");
      expect(resolveStyleProperty(importButton?.props.styles.root, "width")).toBe("100%");
    });

    it("checkpoint at 900px (tablet): renders DataTable with 300px sticky actions", async () => {
      viewportWidth = 900;
      const renderer = await renderPanel({ getSnapshot: jest.fn().mockResolvedValue(snapshot) });

      const table = renderer.root.findByType(DataTable);
      expect(table).toBeDefined();
      const actionsCol = table.props.columns.find((c: any) => c.id === "actions");
      expect(actionsCol.sticky).toBe("right");
      expect(actionsCol.width).toBe("300px");
    });

    it("checkpoint at 1280px (desktop): renders full DataTable with 300px sticky actions", async () => {
      viewportWidth = 1280;
      const renderer = await renderPanel({ getSnapshot: jest.fn().mockResolvedValue(snapshot) });

      const table = renderer.root.findByType(DataTable);
      expect(table).toBeDefined();
      const actionsCol = table.props.columns.find((c: any) => c.id === "actions");
      expect(actionsCol.sticky).toBe("right");
      expect(actionsCol.width).toBe("300px");
    });
  });
});
