import * as React from "react";
import { Pivot, PivotItem, Stack, PrimaryButton } from "@fluentui/react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { PageLayout } from "@core/ui/page/PageLayout";
import type { TssRuntime } from "@features/supportRuntime/useTssRuntime";
import { ENV_TSS_DATA_SOURCE } from "@config/EnvConfig";
import { SupportTeamViewModel } from "../ui/viewModels/SupportTeamViewModel";
import { TssEmployeeViewModel } from "../ui/viewModels/TssEmployeeViewModel";
import { RoutingSimulatorViewModel } from "../ui/viewModels/RoutingSimulatorViewModel";
import { SupportTeamMasterDetailPanel } from "../ui/components/SupportTeamMasterDetailPanel";
import { TssEmployeeListPanel } from "../ui/components/TssEmployeeListPanel";
import { RoutingSimulatorPanel } from "../ui/components/RoutingSimulatorPanel";
import { SupportTeamRepositoryMock } from "../repositories/mocks/SupportTeamRepositoryMock";
import { TssEmployeeRepositoryMock } from "../repositories/mocks/TssEmployeeRepositoryMock";
import { HrmReadRepositoryMock } from "../repositories/mocks/HrmReadRepositoryMock";
import { SharePointHrmReadRepository } from "../repositories/SharePointHrmReadRepository";
import { SharePointTssEmployeeRepository } from "../repositories/SharePointTssEmployeeRepository";
import { SharePointSupportTeamRepository } from "../repositories/SharePointSupportTeamRepository";
import { SharePointTeamScopeRepository } from "../repositories/SharePointTeamScopeRepository";
import { MockTeamScopeRepository } from "../repositories/MockTeamScopeRepository";
import { SupportOrganizationService } from "../services/SupportOrganizationService";
import { RoutingService } from "../services/RoutingService";
import { AuthorizationService } from "@features/supportAccess/services";
import { MockPermissionActionRepository, MockPermissionSetRepository, MockPermissionAssignmentRepository } from "@features/supportAccess/repositories";
import { PermissionPreviewPanel } from "@features/supportAccess/ui/components/PermissionPreviewPanel";
import { DataScopeManagerViewModel } from "@features/supportAccess/ui/viewmodels/DataScopeManagerViewModel";
import { DataScopePreviewPanel } from "@features/supportAccess/ui/components/DataScopePreviewPanel";
import { useIsMobile } from "@core/hooks";
import { ResponsivePivotHeader, IPivotTabItem } from "../ui/components/ResponsivePivotHeader";

const ADM_TAB_ITEMS: IPivotTabItem[] = [
  { key: "employees", headerText: "Nhân sự TSS", itemIcon: "ContactList" },
  { key: "teams", headerText: "Nhóm Hỗ trợ", itemIcon: "Group" },
  { key: "rbac", headerText: "Ma trận Phân quyền", itemIcon: "Permissions" },
  { key: "datascope", headerText: "Phạm vi dữ liệu", itemIcon: "Filter" },
  { key: "routing", headerText: "Mô phỏng Định tuyến", itemIcon: "BranchMerge" },
];

const PRIMARY_BUTTON_STYLES = {
  root: {
    borderRadius: "6px",
    height: "36px",
    fontSize: "13px",
    boxShadow: "0 2px 4px rgba(0, 120, 212, 0.2)",
    transition: "all 0.15s ease-in-out",
    selectors: {
      ":hover": {
        boxShadow: "0 4px 8px rgba(0, 120, 212, 0.3)",
      },
    },
  },
};

export interface IAdmHubPageProps {
  runtime: TssRuntime;
  context?: WebPartContext;
}

export const AdmHubPage: React.FC<IAdmHubPageProps> = ({ runtime, context }) => {
  const isMobile = useIsMobile();
  const [selectedTab, setSelectedTab] = React.useState<string>("employees");

  const isSharePointLive = Boolean(context && String(ENV_TSS_DATA_SOURCE).toLowerCase() === 'sharepoint');

  const { teamVM, employeeVM } = React.useMemo(() => {
    const employeeRepo = isSharePointLive && context
      ? new SharePointTssEmployeeRepository(context)
      : new TssEmployeeRepositoryMock();
    const teamRepo = isSharePointLive && context
      ? new SharePointSupportTeamRepository(context)
      : new SupportTeamRepositoryMock();
    const hrmRepo = isSharePointLive && context
      ? new SharePointHrmReadRepository(context)
      : new HrmReadRepositoryMock();
    const service = new SupportOrganizationService(employeeRepo, teamRepo, hrmRepo);

    const scopeRepo = isSharePointLive && context
      ? new SharePointTeamScopeRepository(context)
      : new MockTeamScopeRepository();
    const routingService = new RoutingService(scopeRepo, teamRepo);
    const tVM = new SupportTeamViewModel(service, routingService, scopeRepo);
    const eVM = new TssEmployeeViewModel(service);
    return { teamVM: tVM, employeeVM: eVM };
  }, [context, isSharePointLive]);

  const routingVM = React.useMemo(() => {
    const teamRepo = isSharePointLive && context
      ? new SharePointSupportTeamRepository(context)
      : new SupportTeamRepositoryMock();
    const scopeRepo = isSharePointLive && context
      ? new SharePointTeamScopeRepository(context)
      : new MockTeamScopeRepository();
    const routingService = new RoutingService(scopeRepo, teamRepo);
    return new RoutingSimulatorViewModel(routingService);
  }, [context, isSharePointLive]);

  const authService = React.useMemo(() => {
    const actionRepo = new MockPermissionActionRepository();
    const setRepo = new MockPermissionSetRepository();
    const assignRepo = new MockPermissionAssignmentRepository();
    return new AuthorizationService(actionRepo, setRepo, assignRepo);
  }, []);

  const dataScopeVM = React.useMemo(() => {
    return new DataScopeManagerViewModel();
  }, []);

  const [isRoutingPanelOpen, setIsRoutingPanelOpen] = React.useState(false);
  const [isPermissionPanelOpen, setIsPermissionPanelOpen] = React.useState(false);
  const [isDataScopePanelOpen, setIsDataScopePanelOpen] = React.useState(false);

  return (
    <PageLayout
      title="Quản trị hệ thống"
      description="Quản lý nhân sự, nhóm HTKT, cấu hình định tuyến ticket, tập quyền RBAC và phễu lọc phạm vi dữ liệu."
    >
      <style>{`
        .adm-pivot-header {
          padding: 6px 20px 0 20px !important;
          background-color: #ffffff !important;
          position: relative !important;
        }
        .adm-pivot-header .ms-Pivot {
          border-bottom: 1px solid #e2e8f0 !important;
          position: relative !important;
          overflow: visible !important;
          height: 40px !important;
        }
        .adm-pivot-header .ms-Pivot-link {
          height: 40px !important;
          line-height: 40px !important;
          margin: 0 !important;
          position: relative !important;
          overflow: visible !important;
        }
        .adm-pivot-header .ms-Pivot-link.is-selected {
          position: relative !important;
          overflow: visible !important;
        }
        .adm-pivot-header .ms-Pivot-link.is-selected::before {
          content: '' !important;
          position: absolute !important;
          bottom: -1px !important;
          left: 0 !important;
          width: 100% !important;
          height: 3px !important;
          background-color: #0078d4 !important;
          z-index: 9999 !important;
        }
      `}</style>
      <div
        style={{
          background: "#ffffff",
          borderRadius: "10px",
          border: "1px solid #e2e8f0",
          boxShadow: "0 1px 3px rgba(0, 0, 0, 0.04)",
          overflow: "hidden",
        }}
      >
        <ResponsivePivotHeader
          selectedKey={selectedTab}
          onSelectTab={setSelectedTab}
          items={ADM_TAB_ITEMS}
        />

        <div style={{ padding: isMobile ? "12px 10px" : "16px 20px" }}>
          {selectedTab === "employees" && (
            <TssEmployeeListPanel viewModel={employeeVM} />
          )}

          {selectedTab === "teams" && (
            <SupportTeamMasterDetailPanel viewModel={teamVM} employeeViewModel={employeeVM} />
          )}

          {selectedTab === "routing" && (
            <Stack tokens={{ childrenGap: 16 }}>
              <Stack horizontal horizontalAlign="space-between" verticalAlign="center">
                <div>
                  <h3 style={{ margin: 0, fontSize: "16px", color: "#0f172a" }}>Mô phỏng Gợi ý Team</h3>
                  <span style={{ fontSize: "12px", color: "#64748b" }}>
                    Thử nghiệm thuật toán định tuyến tự động dựa trên trọng số ngữ cảnh Ticket.
                  </span>
                </div>
                <PrimaryButton
                  text="Mở Bảng Mô Phỏng"
                  iconProps={{ iconName: "BranchMerge" }}
                  onClick={() => setIsRoutingPanelOpen(true)}
                  styles={PRIMARY_BUTTON_STYLES}
                />
              </Stack>
              <RoutingSimulatorPanel
                isOpen={isRoutingPanelOpen}
                onDismiss={() => setIsRoutingPanelOpen(false)}
                viewModel={routingVM}
              />
            </Stack>
          )}

          {selectedTab === "rbac" && (
            <Stack tokens={{ childrenGap: 16 }}>
              <Stack horizontal horizontalAlign="space-between" verticalAlign="center">
                <div>
                  <h3 style={{ margin: 0, fontSize: "16px", color: "#0f172a" }}>Xem trước Phân quyền RBAC</h3>
                  <span style={{ fontSize: "12px", color: "#64748b" }}>
                    Tra cứu ma trận tập quyền và giải trình nguồn gán phân quyền theo tài khoản.
                  </span>
                </div>
                <PrimaryButton
                  text="Mở Bảng Xem Trực Phân Quyền"
                  iconProps={{ iconName: "Permissions" }}
                  onClick={() => setIsPermissionPanelOpen(true)}
                  styles={PRIMARY_BUTTON_STYLES}
                />
              </Stack>
              <PermissionPreviewPanel
                isOpen={isPermissionPanelOpen}
                onDismiss={() => setIsPermissionPanelOpen(false)}
                authService={authService}
              />
            </Stack>
          )}

          {selectedTab === "datascope" && (
            <Stack tokens={{ childrenGap: 16 }}>
              <Stack horizontal horizontalAlign="space-between" verticalAlign="center">
                <div>
                  <h3 style={{ margin: 0, fontSize: "16px", color: "#0f172a" }}>Xem trước Phễu Lọc Phạm vi Dữ liệu</h3>
                  <span style={{ fontSize: "12px", color: "#64748b" }}>
                    Đánh giá phễu lọc dòng (Data Scope Engine) và chuỗi OData query sinh ra.
                  </span>
                </div>
                <PrimaryButton
                  text="Mở Bảng Phễu Lọc Dữ Liệu"
                  iconProps={{ iconName: "Filter" }}
                  onClick={() => setIsDataScopePanelOpen(true)}
                  styles={PRIMARY_BUTTON_STYLES}
                />
              </Stack>
              <DataScopePreviewPanel
                isOpen={isDataScopePanelOpen}
                onDismiss={() => setIsDataScopePanelOpen(false)}
                viewModel={dataScopeVM}
              />
            </Stack>
          )}
        </div>
      </div>
    </PageLayout>
  );
};

export default AdmHubPage;
