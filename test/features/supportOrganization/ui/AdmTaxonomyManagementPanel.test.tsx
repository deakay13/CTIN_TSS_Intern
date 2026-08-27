import * as React from "react";
import { act, create, ReactTestRenderer } from "react-test-renderer";

import { DataTable, PaginationControls } from "@core/ui";
import { MobileActionProvider, useMobileActions } from "@features/layout/dynamicActions";
import { AdmTaxonomyManagementPanel } from "@features/supportOrganization/ui/components/AdmTaxonomyManagementPanel";
import { AdmTaxonomyFormDialog } from "@features/supportOrganization/ui/components/AdmTaxonomyFormDialog";
import type { IAdmTaxonomySnapshot } from "@features/supportOrganization/domain/models/AdmTaxonomy";

let isMobile = false;
let isTablet = false;
let registeredMobileActions: readonly { id: string; label: string; onInvoke: () => void | Promise<void> }[] = [];

jest.mock("@core/hooks", () => ({
  useIsMobile: (breakpoint?: number) => isMobile || (breakpoint === 1024 && isTablet),
}));
jest.mock("@core/ui", () => {
  const React = require("react");
  const actual = jest.requireActual("@core/ui");
  return {
    ...actual,
    DataTable: (props: any) => React.createElement("data-table", props),
    PaginationControls: (props: any) => React.createElement("pagination-controls", props),
    Modal: (props: any) => React.createElement("modal", props, props.children, props.footer),
    ModalPrimaryButton: (props: any) => React.createElement("modal-primary-button", props, props.children),
    ModalSecondaryButton: (props: any) => React.createElement("modal-secondary-button", props, props.children),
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

const emptySnapshot: IAdmTaxonomySnapshot = {
  domains: [],
  specializations: [],
  technologies: [],
};

const domainSnapshot: IAdmTaxonomySnapshot = {
  domains: [{
    id: 101,
    code: "DOMAIN-OPS",
    title: "Lĩnh vực vận hành",
    sortOrder: 0,
    isActive: true,
  }],
  specializations: [],
  technologies: [],
};

const specializationSnapshot: IAdmTaxonomySnapshot = {
  domains: domainSnapshot.domains,
  specializations: [{
    id: 201,
    code: "SPEC-OPS",
    title: "Chuyên môn vận hành",
    domainId: 101,
    domainTitle: "Lĩnh vực vận hành",
    sortOrder: 0,
    isActive: true,
  }],
  technologies: [],
};

const paginatedDomainSnapshot: IAdmTaxonomySnapshot = {
  domains: Array.from({ length: 11 }, (_, index) => ({
    id: index + 1,
    code: `PAGED-DOMAIN-${String(index + 1).padStart(2, "0")}`,
    title: `Lĩnh vực phân trang ${index + 1}`,
    sortOrder: index + 1,
    isActive: true,
  })),
  specializations: [],
  technologies: [],
};

const MobileActionProbe: React.FC = () => {
  registeredMobileActions = useMobileActions().state.actions;
  return null;
};

describe("AdmTaxonomyManagementPanel", () => {
  beforeEach(() => {
    isMobile = true;
    isTablet = false;
    registeredMobileActions = [];
  });

  it("registers the mobile create action and opens the existing taxonomy dialog", async () => {
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(
        <MobileActionProvider>
          <AdmTaxonomyManagementPanel service={{ getSnapshot: jest.fn().mockResolvedValue(emptySnapshot) } as any} />
          <MobileActionProbe />
        </MobileActionProvider>,
      );
      await Promise.resolve();
    });

    expect(registeredMobileActions).toHaveLength(1);
    expect(registeredMobileActions[0].id).toBe("adm:taxonomy:create");
    expect(registeredMobileActions[0].label).toBe("Thêm lĩnh vực");

    act(() => { void registeredMobileActions[0].onInvoke(); });

    expect(renderer.root.findByType(AdmTaxonomyFormDialog).props.isOpen).toBe(true);
  });

  it("emits a JSON pagination diagnostic without catalog records", async () => {
    isMobile = false;
    const consoleInfo = jest.spyOn(console, "info").mockImplementation();

    try {
      await act(async () => {
        create(
          <MobileActionProvider>
            <AdmTaxonomyManagementPanel service={{ getSnapshot: jest.fn().mockResolvedValue(emptySnapshot) } as any} />
            <MobileActionProbe />
          </MobileActionProvider>,
        );
        await Promise.resolve();
      });

      const diagnosticCall = consoleInfo.mock.calls.find(
        ([event]) => event === "[ADM_TAXONOMY_PAGINATION_DIAGNOSTIC]",
      );
      expect(diagnosticCall).toBeDefined();
      expect(JSON.parse(String(diagnosticCall?.[1]))).toMatchObject({
        event: "ADM_TAXONOMY_PAGINATION_DIAGNOSTIC",
        selectedKind: "domain",
        renderer: "DataTable",
        visibleRecordCount: 0,
        pagination: {
          enabled: true,
          configuredPageSize: 10,
          expectedPageSize: 10,
          expectedPageCount: 0,
        },
      });
    } finally {
      consoleInfo.mockRestore();
    }
  });

  it("paginates mobile cards with 10 records on each initial page", async () => {
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(
        <MobileActionProvider>
          <AdmTaxonomyManagementPanel service={{ getSnapshot: jest.fn().mockResolvedValue(paginatedDomainSnapshot) } as any} />
          <MobileActionProbe />
        </MobileActionProvider>,
      );
      await Promise.resolve();
    });

    const pagination = renderer.root.findByType(PaginationControls);
    expect(pagination.props).toMatchObject({
      currentPage: 1,
      totalPages: 2,
      pageSize: 10,
      totalItems: 11,
    });
    expect(JSON.stringify(renderer.toJSON())).toContain("PAGED-DOMAIN-10");
    expect(JSON.stringify(renderer.toJSON())).not.toContain("PAGED-DOMAIN-11");

    act(() => { pagination.props.onPageChange(2); });

    expect(renderer.root.findByType(PaginationControls).props.currentPage).toBe(2);
    expect(JSON.stringify(renderer.toJSON())).toContain("PAGED-DOMAIN-11");
    expect(JSON.stringify(renderer.toJSON())).not.toContain("PAGED-DOMAIN-01");
  });

  it("configures the desktop table with the standard paginator", async () => {
    isMobile = false;
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(
        <MobileActionProvider>
          <AdmTaxonomyManagementPanel service={{ getSnapshot: jest.fn().mockResolvedValue(paginatedDomainSnapshot) } as any} />
          <MobileActionProbe />
        </MobileActionProvider>,
      );
      await Promise.resolve();
    });

    const table = renderer.root.findByType(DataTable);
    expect(table.props).toMatchObject({
      scrollMode: "page",
      showPagination: true,
      pageSize: 10,
    });
  });

  it("keeps the child creation action available at the tablet breakpoint", async () => {
    isMobile = false;
    isTablet = true;
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(
        <MobileActionProvider>
          <AdmTaxonomyManagementPanel service={{ getSnapshot: jest.fn().mockResolvedValue(domainSnapshot) } as any} />
          <MobileActionProbe />
        </MobileActionProvider>,
      );
      await Promise.resolve();
    });

    const table = renderer.root.findByType(DataTable);
    const actionColumn = table.props.columns.find((column: { id: string }) => column.id === "actions");
    let actionRenderer!: ReactTestRenderer;
    act(() => {
      actionRenderer = create(actionColumn.render(domainSnapshot.domains[0]));
    });
    const addSpecialization = actionRenderer.root.findByProps({
      ariaLabel: "Thêm chuyên môn thuộc Lĩnh vực vận hành",
    });
    act(() => { addSpecialization.props.onClick(); });

    const dialog = renderer.root.findByType(AdmTaxonomyFormDialog);
    expect(dialog.props.kind).toBe("specialization");
    expect(dialog.props.initialParentId).toBe(101);
  });

  it("opens a specialization form with the selected domain when resuming from a domain row", async () => {
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(
        <MobileActionProvider>
          <AdmTaxonomyManagementPanel service={{ getSnapshot: jest.fn().mockResolvedValue(domainSnapshot) } as any} />
          <MobileActionProbe />
        </MobileActionProvider>,
      );
      await Promise.resolve();
    });

    const addSpecialization = renderer.root.findByProps({ ariaLabel: "Thêm chuyên môn thuộc Lĩnh vực vận hành" });
    act(() => { addSpecialization.props.onClick(); });

    const dialog = renderer.root.findByType(AdmTaxonomyFormDialog);
    expect(dialog.props.kind).toBe("specialization");
    expect(dialog.props.initialParentId).toBe(101);
  });

  it("offers the next step after creating a domain and preselects that domain", async () => {
    const service = {
      getSnapshot: jest.fn()
        .mockResolvedValueOnce(emptySnapshot)
        .mockResolvedValueOnce(domainSnapshot),
      createDomain: jest.fn().mockResolvedValue(undefined),
    };
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(
        <MobileActionProvider>
          <AdmTaxonomyManagementPanel service={service as any} />
          <MobileActionProbe />
        </MobileActionProvider>,
      );
      await Promise.resolve();
    });

    act(() => { void registeredMobileActions[0].onInvoke(); });
    const domainDialog = renderer.root.findByType(AdmTaxonomyFormDialog);
    const draft = {
      code: "DOMAIN-OPS",
      title: "Lĩnh vực vận hành",
      sortOrder: 0,
      isActive: true,
    };

    await act(async () => {
      await domainDialog.props.onSave(draft);
    });
    expect(service.createDomain).toHaveBeenCalledWith(draft);

    act(() => { domainDialog.props.onDismiss(); });
    const continueButton = renderer.root.findByProps({
      ariaLabel: "Tiếp tục thêm chuyên môn cho Lĩnh vực vận hành",
    });
    act(() => { continueButton.props.onClick(); });

    const specializationDialog = renderer.root.findByType(AdmTaxonomyFormDialog);
    expect(specializationDialog.props.kind).toBe("specialization");
    expect(specializationDialog.props.initialParentId).toBe(101);
  });

  it("offers the technology step after creating a specialization", async () => {
    const service = {
      getSnapshot: jest.fn()
        .mockResolvedValueOnce(domainSnapshot)
        .mockResolvedValueOnce(specializationSnapshot),
      createSpecialization: jest.fn().mockResolvedValue(undefined),
    };
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(
        <MobileActionProvider>
          <AdmTaxonomyManagementPanel service={service as any} />
          <MobileActionProbe />
        </MobileActionProvider>,
      );
      await Promise.resolve();
    });

    const addSpecialization = renderer.root.findByProps({
      ariaLabel: "Thêm chuyên môn thuộc Lĩnh vực vận hành",
    });
    act(() => { addSpecialization.props.onClick(); });
    const specializationDialog = renderer.root.findByType(AdmTaxonomyFormDialog);
    const draft = {
      code: "SPEC-OPS",
      title: "Chuyên môn vận hành",
      domainId: 101,
      sortOrder: 0,
      isActive: true,
    };

    await act(async () => {
      await specializationDialog.props.onSave(draft);
    });
    expect(service.createSpecialization).toHaveBeenCalledWith(draft);

    act(() => { specializationDialog.props.onDismiss(); });
    const continueButton = renderer.root.findByProps({
      ariaLabel: "Tiếp tục thêm công nghệ cho Chuyên môn vận hành",
    });
    act(() => { continueButton.props.onClick(); });

    const technologyDialog = renderer.root.findByType(AdmTaxonomyFormDialog);
    expect(technologyDialog.props.kind).toBe("technology");
    expect(technologyDialog.props.initialParentId).toBe(201);
  });

  it("allows stopping after a completed step without removing the saved record", async () => {
    const service = {
      getSnapshot: jest.fn()
        .mockResolvedValueOnce(emptySnapshot)
        .mockResolvedValueOnce(domainSnapshot),
      createDomain: jest.fn().mockResolvedValue(undefined),
    };
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(
        <MobileActionProvider>
          <AdmTaxonomyManagementPanel service={service as any} />
          <MobileActionProbe />
        </MobileActionProvider>,
      );
      await Promise.resolve();
    });

    act(() => { void registeredMobileActions[0].onInvoke(); });
    const domainDialog = renderer.root.findByType(AdmTaxonomyFormDialog);
    await act(async () => {
      await domainDialog.props.onSave({
        code: "DOMAIN-OPS",
        title: "Lĩnh vực vận hành",
        sortOrder: 0,
        isActive: true,
      });
    });
    act(() => { domainDialog.props.onDismiss(); });

    const skipButton = renderer.root.findByProps({
      ariaLabel: "Bỏ qua bước thêm chuyên môn cho Lĩnh vực vận hành",
    });
    act(() => { skipButton.props.onClick(); });

    expect(service.createDomain).toHaveBeenCalledTimes(1);
    expect(renderer.root.findAllByProps({
      ariaLabel: "Tiếp tục thêm chuyên môn cho Lĩnh vực vận hành",
    })).toHaveLength(0);
  });

  it("clears a previous create error before opening an edit form", async () => {
    const service = {
      getSnapshot: jest.fn().mockResolvedValue(domainSnapshot),
      createDomain: jest.fn().mockRejectedValue(new Error("Mã Lĩnh vực đã tồn tại.")),
    };
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(
        <MobileActionProvider>
          <AdmTaxonomyManagementPanel service={service as any} />
          <MobileActionProbe />
        </MobileActionProvider>,
      );
      await Promise.resolve();
    });

    act(() => { void registeredMobileActions[0].onInvoke(); });
    const createDialog = renderer.root.findByType(AdmTaxonomyFormDialog);
    await act(async () => {
      await createDialog.props.onSave({
        code: "DOMAIN-OPS",
        title: "Lĩnh vực vận hành",
        sortOrder: 0,
        isActive: true,
      });
    });
    expect(renderer.root.findByType(AdmTaxonomyFormDialog).props.errorMessage)
      .toBe("Mã Lĩnh vực đã tồn tại.");

    act(() => { renderer.root.findByType(AdmTaxonomyFormDialog).props.onDismiss(); });
    const editButton = renderer.root.findByProps({ text: "Chỉnh sửa" });
    act(() => { editButton.props.onClick(); });

    const editDialog = renderer.root.findByType(AdmTaxonomyFormDialog);
    expect(editDialog.props.item.id).toBe(101);
    expect(editDialog.props.errorMessage).toBeUndefined();
  });

});
