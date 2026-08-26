import * as React from "react";
import { DetailsList, PrimaryButton } from "@fluentui/react";
import { act, create, ReactTestRenderer } from "react-test-renderer";

import { EmployeeCapabilityManagementPanel } from "@features/supportOrganization/ui/components/EmployeeCapabilityManagementPanel";
import { EmployeeCapabilityFormDialog } from "@features/supportOrganization/ui/components/EmployeeCapabilityFormDialog";
import type { IEmployeeCapabilitySnapshot } from "@features/supportOrganization/domain/models/EmployeeCapability";
import { MobileActionProvider, useMobileActions } from "@features/layout/dynamicActions";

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

const emptySnapshot: IEmployeeCapabilitySnapshot = {
  capabilities: [], employees: [], domains: [], specializations: [], projects: [],
};

const snapshot: IEmployeeCapabilitySnapshot = {
  ...emptySnapshot,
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

const MobileActionProbe: React.FC = () => {
  registeredMobileActions = useMobileActions().state.actions;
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

  const renderPanelWithMobileActions = async (service: any): Promise<ReactTestRenderer> => {
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(
        <MobileActionProvider>
          <EmployeeCapabilityManagementPanel service={service} />
          <MobileActionProbe />
        </MobileActionProvider>,
      );
      await Promise.resolve();
    });
    return renderer;
  };

  beforeEach(() => {
    isMobile = false;
    registeredMobileActions = [];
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

  it("uses DetailsList on tablet/desktop and cards on mobile", async () => {
    const service = { getSnapshot: jest.fn().mockResolvedValue(snapshot) };
    const desktop = await renderPanel(service);
    expect(desktop.root.findByType(DetailsList).props.items).toHaveLength(1);

    isMobile = true;
    const mobile = await renderPanel(service);
    expect(mobile.root.findAllByProps({ "data-testid": "employee-capability-card" }).length).toBeGreaterThan(0);
  });

  it("registers the mobile create action and opens the same dialog", async () => {
    isMobile = true;
    const renderer = await renderPanelWithMobileActions({ getSnapshot: jest.fn().mockResolvedValue(emptySnapshot) });

    expect(registeredMobileActions).toHaveLength(1);
    expect(registeredMobileActions[0].id).toBe("adm:capabilities:create");
    expect(registeredMobileActions[0].label).toBe("Thêm năng lực");

    act(() => { void registeredMobileActions[0].onInvoke(); });

    expect(renderer.root.findByType(EmployeeCapabilityFormDialog).props.isOpen).toBe(true);
  });
});
