import * as React from "react";
import { act, create, ReactTestRenderer } from "react-test-renderer";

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
});
