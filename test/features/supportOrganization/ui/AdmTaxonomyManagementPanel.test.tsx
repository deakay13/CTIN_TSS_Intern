import * as React from "react";
import { MessageBar } from "@fluentui/react";
import { act, create, ReactTestRenderer } from "react-test-renderer";

import { ConfirmDialog } from "@core/ui/fields";
import { MobileActionProvider, useMobileActions } from "@features/layout/dynamicActions";
import { AdmTaxonomyManagementPanel } from "@features/supportOrganization/ui/components/AdmTaxonomyManagementPanel";
import { AdmTaxonomyFormDialog } from "@features/supportOrganization/ui/components/AdmTaxonomyFormDialog";
import type { IAdmTaxonomySnapshot } from "@features/supportOrganization/domain/models/AdmTaxonomy";

let isMobile = false;
let registeredMobileActions: readonly { id: string; label: string; onInvoke: () => void | Promise<void> }[] = [];

jest.mock("@core/hooks", () => ({ useIsMobile: () => isMobile }));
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

const MobileActionProbe: React.FC = () => {
  registeredMobileActions = useMobileActions().state.actions;
  return null;
};

describe("AdmTaxonomyManagementPanel", () => {
  beforeEach(() => {
    isMobile = true;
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

  it("keeps a failed status change message inside the confirmation dialog", async () => {
    const errorMessage = "Không thể ngừng Lĩnh vực vì vẫn còn Chuyên môn đang hoạt động.";
    const service = {
      getSnapshot: jest.fn().mockResolvedValue(domainSnapshot),
      setDomainActive: jest.fn().mockRejectedValue(new Error(errorMessage)),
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

    act(() => { renderer.root.findByProps({ text: "Ngừng" }).props.onClick(); });
    const confirmation = renderer.root.findByType(ConfirmDialog);
    await act(async () => { await confirmation.props.onConfirm(); });

    const failedConfirmation = renderer.root.findByType(ConfirmDialog);
    expect(failedConfirmation.props.open).toBe(true);
    expect(failedConfirmation.props.title).toBe("Không thể ngừng hoạt động");
    expect(failedConfirmation.props.subText).toBe(errorMessage);
    expect(failedConfirmation.props.confirmLabel).toBe("Thử lại");
    expect(renderer.root.findAllByType(MessageBar)).toHaveLength(0);
  });
});
