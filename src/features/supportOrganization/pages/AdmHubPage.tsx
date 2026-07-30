import * as React from "react";
import { Pivot, PivotItem, Stack, PrimaryButton, MessageBar, MessageBarType } from "@fluentui/react";
import { PageLayout } from "@core/ui/page/PageLayout";
import type { TssRuntime } from "@features/supportRuntime/useTssRuntime";
import { SupportTeamViewModel } from "../ui/viewModels/SupportTeamViewModel";
import { RoutingSimulatorViewModel } from "../ui/viewModels/RoutingSimulatorViewModel";
import { SupportTeamMasterDetailPanel } from "../ui/components/SupportTeamMasterDetailPanel";
import { RoutingSimulatorPanel } from "../ui/components/RoutingSimulatorPanel";
import { SupportTeamRepositoryMock } from "../repositories/mocks/SupportTeamRepositoryMock";
import { TssEmployeeRepositoryMock } from "../repositories/mocks/TssEmployeeRepositoryMock";
import { HrmReadRepositoryMock } from "../repositories/mocks/HrmReadRepositoryMock";
import { MockTeamScopeRepository } from "../repositories/MockTeamScopeRepository";
import { SupportOrganizationService } from "../services/SupportOrganizationService";
import { RoutingService } from "../services/RoutingService";
import { AuthorizationService } from "@features/supportAccess/services";
import { MockPermissionActionRepository, MockPermissionSetRepository, MockPermissionAssignmentRepository } from "@features/supportAccess/repositories";
import { PermissionPreviewPanel } from "@features/supportAccess/ui/components/PermissionPreviewPanel";
import { DataScopeManagerViewModel } from "@features/supportAccess/ui/viewmodels/DataScopeManagerViewModel";
import { DataScopePreviewPanel } from "@features/supportAccess/ui/components/DataScopePreviewPanel";

export interface IAdmHubPageProps {
  runtime: TssRuntime;
}

export const AdmHubPage: React.FC<IAdmHubPageProps> = ({ runtime }) => {
  const [selectedTab, setSelectedTab] = React.useState<string>("teams");

  const teamVM = React.useMemo(() => {
    const employeeRepo = new TssEmployeeRepositoryMock();
    const teamRepo = new SupportTeamRepositoryMock();
    const hrmRepo = new HrmReadRepositoryMock();
    const service = new SupportOrganizationService(employeeRepo, teamRepo, hrmRepo);
    const scopeRepo = new MockTeamScopeRepository();
    const routingService = new RoutingService(scopeRepo, teamRepo);
    return new SupportTeamViewModel(service, routingService, scopeRepo);
  }, []);

  const routingVM = React.useMemo(() => {
    const teamRepo = new SupportTeamRepositoryMock();
    const scopeRepo = new MockTeamScopeRepository();
    const routingService = new RoutingService(scopeRepo, teamRepo);
    return new RoutingSimulatorViewModel(routingService);
  }, []);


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
      title="Quản trị hệ thống (ADM)"
      description="Quản lý nhân sự, nhóm HTKT, cấu hình định tuyến ticket, tập quyền RBAC và phễu lọc phạm vi dữ liệu."
    >
      <Stack tokens={{ childrenGap: 16 }}>
        <Pivot
          selectedKey={selectedTab}
          onLinkClick={(item) => item && setSelectedTab(item.props.itemKey || "teams")}
          headersOnly
        >
          <PivotItem headerText="👥 Nhân sự & Nhóm HTKT" itemKey="teams" />
          <PivotItem headerText="🔀 Mô phỏng Định tuyến" itemKey="routing" />
          <PivotItem headerText="🔑 Ma trận Phân quyền (RBAC)" itemKey="rbac" />
          <PivotItem headerText="🎯 Phạm vi dữ liệu (Data Scope)" itemKey="datascope" />
        </Pivot>

        {selectedTab === "teams" && (
          <SupportTeamMasterDetailPanel viewModel={teamVM} />
        )}

        {selectedTab === "routing" && (
          <Stack tokens={{ childrenGap: 12 }} style={{ padding: 16, background: "#ffffff", borderRadius: 4, border: "1px solid #edebe9" }}>
            <MessageBar messageBarType={MessageBarType.info}>
              Công cụ thử nghiệm và kiểm tra thuật toán định tuyến tự động (Specific-First Scoring Engine & Conflict Detection).
            </MessageBar>
            <div>
              <PrimaryButton text="Mở bảng Mô phỏng Định tuyến" iconProps={{ iconName: "TestAutoSolid" }} onClick={() => setIsRoutingPanelOpen(true)} />
            </div>
            <RoutingSimulatorPanel
              isOpen={isRoutingPanelOpen || selectedTab === "routing"}
              onDismiss={() => setIsRoutingPanelOpen(false)}
              viewModel={routingVM}
            />
          </Stack>
        )}

        {selectedTab === "rbac" && (
          <Stack tokens={{ childrenGap: 12 }} style={{ padding: 16, background: "#ffffff", borderRadius: 4, border: "1px solid #edebe9" }}>
            <MessageBar messageBarType={MessageBarType.info}>
              Ma trận tra cứu và giải trình nguồn gán phân quyền theo User, M365 Group và Support Team.
            </MessageBar>
            <div>
              <PrimaryButton text="Mở ma trận tra cứu Phân quyền" iconProps={{ iconName: "Permissions" }} onClick={() => setIsPermissionPanelOpen(true)} />
            </div>
            <PermissionPreviewPanel
              isOpen={isPermissionPanelOpen || selectedTab === "rbac"}
              onDismiss={() => setIsPermissionPanelOpen(false)}
              authService={authService}
            />
          </Stack>
        )}

        {selectedTab === "datascope" && (
          <Stack tokens={{ childrenGap: 12 }} style={{ padding: 16, background: "#ffffff", borderRadius: 4, border: "1px solid #edebe9" }}>
            <MessageBar messageBarType={MessageBarType.info}>
              Động cơ phễu lọc dữ liệu dòng (Row-level Data Scope Engine & OData $filter Generator).
            </MessageBar>
            <div>
              <PrimaryButton text="Mở xem trước Phễu lọc dữ liệu Data Scope" iconProps={{ iconName: "Filter" }} onClick={() => setIsDataScopePanelOpen(true)} />
            </div>
            <DataScopePreviewPanel
              isOpen={isDataScopePanelOpen || selectedTab === "datascope"}
              onDismiss={() => setIsDataScopePanelOpen(false)}
              viewModel={dataScopeVM}
            />
          </Stack>
        )}
      </Stack>
    </PageLayout>
  );
};
