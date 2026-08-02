import * as React from "react";
import { MessageBar, MessageBarType, Stack } from "@fluentui/react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_DATA_SOURCE } from "@config/EnvConfig";
import { PageLayout } from "@core/ui";
import { useIsMobile } from "@core/hooks";

import { RoutingService } from "../services/RoutingService";
import { MockTeamScopeRepository } from "../repositories/MockTeamScopeRepository";
import { SharePointTeamScopeRepository } from "../repositories/SharePointTeamScopeRepository";
import { RoutingSimulatorViewModel } from "../ui/viewModels/RoutingSimulatorViewModel";
import { RoutingSimulatorPanel } from "../ui/components/RoutingSimulatorPanel";

import { TssEmployeeRepositoryMock } from "../repositories/mocks/TssEmployeeRepositoryMock";
import { SupportTeamRepositoryMock } from "../repositories/mocks/SupportTeamRepositoryMock";
import { HrmReadRepositoryMock } from "../repositories/mocks/HrmReadRepositoryMock";
import { SharePointTssEmployeeRepository } from "../repositories/SharePointTssEmployeeRepository";
import { SharePointSupportTeamRepository } from "../repositories/SharePointSupportTeamRepository";
import { SharePointHrmReadRepository } from "../repositories/SharePointHrmReadRepository";
import { SupportOrganizationService } from "../services/SupportOrganizationService";
import { TssEmployeeViewModel } from "../ui/viewModels/TssEmployeeViewModel";
import { SupportTeamViewModel } from "../ui/viewModels/SupportTeamViewModel";

import { TssEmployeeListPanel } from "../ui/components/TssEmployeeListPanel";
import { SupportTeamMasterDetailPanel } from "../ui/components/SupportTeamMasterDetailPanel";
import { AdmTabHeader } from "../ui/components/AdmTabHeader";
import { ResponsivePivotHeader } from "../ui/components/ResponsivePivotHeader";

import { SharePointPermissionActionRepository } from "../../supportAccess/repositories/SharePointPermissionActionRepository";
import { SharePointPermissionSetRepository } from "../../supportAccess/repositories/SharePointPermissionSetRepository";
import { SharePointPermissionAssignmentRepository } from "../../supportAccess/repositories/SharePointPermissionAssignmentRepository";
import { SharePointDataScopeCatalogSearchProvider } from "../../supportAccess/repositories/SharePointDataScopeCatalogSearchProvider";
import { MockPermissionActionRepository } from "../../supportAccess/repositories/mock/MockPermissionActionRepository";
import { MockPermissionSetRepository } from "../../supportAccess/repositories/mock/MockPermissionSetRepository";
import { MockPermissionAssignmentRepository } from "../../supportAccess/repositories/mock/MockPermissionAssignmentRepository";
import { AuthorizationService } from "../../supportAccess/services/AuthorizationService";
import { M365GroupMembershipUnavailableProvider, PermissionPreviewService } from "../../supportAccess/services";
import {
  SupportOrganizationTeamMembershipProvider,
  SupportOrganizationUserDirectoryProvider,
} from "../services/PermissionPreviewPrincipalProviders";
import { MockDataScopeCatalogSearchProvider } from "../../supportAccess/services/MockDataScopeCatalogSearchProvider";
import { PermissionAssignmentViewModel } from "../../supportAccess/ui/viewmodels/PermissionAssignmentViewModel";
import { PermissionAssignmentListTable } from "../../supportAccess/ui/components/PermissionAssignmentListTable";
import {
  CreateAssignmentDialog,
  type CreateAssignmentParams,
  type CreateAssignmentResult,
  type TeamSuggestionState,
} from "../../supportAccess/ui/components/CreateAssignmentDialog";
import { PermissionPreviewPanel } from "../../supportAccess/ui/components/PermissionPreviewPanel";
import { DataScopePreviewPanel } from "../../supportAccess/ui/components/DataScopePreviewPanel";
import { PermissionCatalogModal } from "../../supportAccess/ui/components/PermissionCatalogModal";

const ADM_TAB_ITEMS = [
  { key: "employees", headerText: "Nhân sự TSS", itemIcon: "People" },
  { key: "teams", headerText: "Nhóm Hỗ trợ", itemIcon: "Group" },
  { key: "rbac", headerText: "Ma trận Phân quyền", itemIcon: "Permissions" },
  { key: "datascope", headerText: "Phạm vi dữ liệu", itemIcon: "Filter" },
  { key: "routing", headerText: "Mô phỏng Định tuyến", itemIcon: "BranchMerge" },
];

export interface IAdmHubPageProps {
  runtime?: any;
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

  const { authService, permissionPreviewService, assignmentVM, setRepo, actionRepo } = React.useMemo(() => {
    let actionR, setR, assignR;
    if (isSharePointLive && context) {
      actionR = new SharePointPermissionActionRepository(context);
      setR = new SharePointPermissionSetRepository(context);
      assignR = new SharePointPermissionAssignmentRepository(context);
    } else {
      actionR = new MockPermissionActionRepository();
      setR = new MockPermissionSetRepository();
      assignR = new MockPermissionAssignmentRepository();
    }
    const service = new AuthorizationService(actionR, setR, assignR);
    const vm = new PermissionAssignmentViewModel(assignR, setR, service);
    const employeeRepo = isSharePointLive && context
      ? new SharePointTssEmployeeRepository(context)
      : new TssEmployeeRepositoryMock();
    const teamRepo = isSharePointLive && context
      ? new SharePointSupportTeamRepository(context)
      : new SupportTeamRepositoryMock();
    const previewService = new PermissionPreviewService(
      actionR,
      setR,
      assignR,
      new SupportOrganizationUserDirectoryProvider(employeeRepo),
      new SupportOrganizationTeamMembershipProvider(teamRepo),
      new M365GroupMembershipUnavailableProvider(),
    );
    return { authService: service, permissionPreviewService: previewService, assignmentVM: vm, setRepo: setR, actionRepo: actionR };
  }, [context, isSharePointLive]);

  const previewViewerEmail = context?.pageContext.user.email || runtime?.currentUser?.email || '';

  const dataScopeCatalogProvider = React.useMemo(
    () => isSharePointLive && context
      ? new SharePointDataScopeCatalogSearchProvider(context)
      : new MockDataScopeCatalogSearchProvider(),
    [context, isSharePointLive],
  );

  const [isRoutingPanelOpen, setIsRoutingPanelOpen] = React.useState(false);
  const [isPermissionPanelOpen, setIsPermissionPanelOpen] = React.useState(false);
  const [isCatalogModalOpen, setIsCatalogModalOpen] = React.useState(false);
  const [isDataScopePanelOpen, setIsDataScopePanelOpen] = React.useState(false);
  const [refreshTrigger, setRefreshTrigger] = React.useState(0);
  const [teamSuggestionState, setTeamSuggestionState] =
    React.useState<TeamSuggestionState>("loading");

  const dynamicUserSuggestions = React.useMemo(() => {
    if (!employeeVM.employees || employeeVM.employees.length === 0) return undefined;
    return employeeVM.employees.map((emp) => ({
      name: emp.displayName || emp.employeeId,
      key: emp.email || emp.upn || emp.employeeId,
      title: emp.departmentName ? `Đơn vị: ${emp.departmentName}` : emp.region ? `Khu vực: ${emp.region}` : 'Nhân sự TSS',
    }));
  }, [employeeVM.employees]);

  const dynamicTeamSuggestions = React.useMemo(() => {
    return teamVM.assignableTeams.map((t) => ({
      name: t.teamName,
      key: t.teamCode,
      title: t.region ? `Khu vực: ${t.region}` : 'Mã Đội HTKT',
    }));
  }, [teamVM, refreshTrigger]);

  const reloadTeamSuggestions = React.useCallback(async (): Promise<void> => {
    setTeamSuggestionState("loading");
    await teamVM.loadData();

    if (teamVM.errorMessage) {
      setTeamSuggestionState("error");
    } else if (teamVM.assignableTeams.length === 0) {
      setTeamSuggestionState("empty");
    } else {
      setTeamSuggestionState("ready");
    }

    setRefreshTrigger((previous) => previous + 1);
  }, [teamVM]);

  const saveAssignment = React.useCallback(async (
    params: CreateAssignmentParams
  ): Promise<CreateAssignmentResult> => {
    if (params.principalType === "M365Group") {
      return { success: false, message: "Nhóm M365 đang tạm hoãn triển khai." };
    }

    let principalKey = params.principalKey;
    if (params.principalType === "SupportTeam") {
      const validation = await teamVM.validateAssignableTeam(params.principalKey);
      if (validation.isValid === false) {
        return { success: false, message: validation.message };
      }
      principalKey = validation.teamCode;
    }

    const success = await assignmentVM.createAssignment({ ...params, principalKey });
    setRefreshTrigger((previous) => previous + 1);
    return success
      ? { success: true }
      : {
          success: false,
          message: assignmentVM.errorMessage || "Không thể tạo gán quyền mới.",
        };
  }, [assignmentVM, teamVM]);

  React.useEffect(() => {
    if (selectedTab === "rbac" || selectedTab === "datascope") {
      void assignmentVM.loadData().then(() =>
        setRefreshTrigger((previous) => previous + 1)
      );
    }
    if (selectedTab === "rbac") {
      void reloadTeamSuggestions();
      void employeeVM.loadEmployees().then(() =>
        setRefreshTrigger((previous) => previous + 1)
      );
    }
  }, [selectedTab, assignmentVM, employeeVM, reloadTeamSuggestions]);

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
            <SupportTeamMasterDetailPanel context={context} viewModel={teamVM} employeeViewModel={employeeVM} />
          )}

          {selectedTab === "routing" && (
            <Stack tokens={{ childrenGap: 16 }}>
              <AdmTabHeader
                title="Mô phỏng Gợi ý Team"
                subtitle="Thử nghiệm thuật toán định tuyến tự động dựa trên trọng số ngữ cảnh Ticket."
                badgeText="Auto-Routing"
                iconName="BranchMerge"
                actionText="Mở Bảng Mô Phỏng"
                actionIconName="BranchMerge"
                onActionClick={() => setIsRoutingPanelOpen(true)}
              />
              <RoutingSimulatorPanel
                isOpen={isRoutingPanelOpen}
                onDismiss={() => setIsRoutingPanelOpen(false)}
                viewModel={routingVM}
              />
            </Stack>
          )}

          {selectedTab === "rbac" && (
            <Stack tokens={{ childrenGap: 16 }}>
              {assignmentVM.errorMessage && (
                <MessageBar
                  messageBarType={MessageBarType.error}
                  onDismiss={() => {
                    assignmentVM.clearMessages();
                    setRefreshTrigger((prev) => prev + 1);
                  }}
                  isMultiline={false}
                >
                  {assignmentVM.errorMessage}
                </MessageBar>
              )}
              {assignmentVM.successMessage && (
                <MessageBar
                  messageBarType={MessageBarType.success}
                  onDismiss={() => {
                    assignmentVM.clearMessages();
                    setRefreshTrigger((prev) => prev + 1);
                  }}
                  isMultiline={false}
                >
                  {assignmentVM.successMessage}
                </MessageBar>
              )}

              <AdmTabHeader
                title="Quản lý & Tra cứu Phân quyền RBAC"
                subtitle="Quản lý danh sách gán phân quyền cho User, M365 Group, Support Team và kiểm tra ma trận hiệu lực."
                badgeText="Hệ thống RBAC v2"
                iconName="Permissions"
                actionText="Quản lý Tập quyền"
                actionIconName="Shield"
                onActionClick={() => setIsCatalogModalOpen(true)}
                secondaryActionText="Xem trước Phân quyền"
                secondaryActionIconName="Permissions"
                onSecondaryActionClick={() => setIsPermissionPanelOpen(true)}
              />

              <PermissionAssignmentListTable
                assignments={assignmentVM.assignments}
                isLoading={assignmentVM.isLoading}
                onOpenCreateDialog={() => {
                  assignmentVM.openCreateDialog();
                  setRefreshTrigger((prev) => prev + 1);
                }}
                onDeactivate={async (id) => {
                  const ok = await assignmentVM.deactivateAssignment(id);
                  setRefreshTrigger((prev) => prev + 1);
                  return ok;
                }}
              />

              <CreateAssignmentDialog
                isOpen={assignmentVM.isCreateDialogOpen}
                permissionSets={assignmentVM.permissionSets}
                userSuggestions={dynamicUserSuggestions}
                teamSuggestions={dynamicTeamSuggestions}
                teamSuggestionState={teamSuggestionState}
                onReloadTeamSuggestions={reloadTeamSuggestions}
                dataScopeCatalogProvider={dataScopeCatalogProvider}
                isLoading={assignmentVM.isLoading}
                onDismiss={() => {
                  assignmentVM.closeCreateDialog();
                  setRefreshTrigger((prev) => prev + 1);
                }}
                onSave={saveAssignment}
              />

              <PermissionCatalogModal
                isOpen={isCatalogModalOpen}
                onDismiss={() => setIsCatalogModalOpen(false)}
                setRepo={setRepo}
                actionRepo={actionRepo}
                onCatalogChanged={() => {
                  assignmentVM.loadData().then(() => setRefreshTrigger((prev) => prev + 1));
                }}
              />

              <PermissionPreviewPanel
                isOpen={isPermissionPanelOpen}
                onDismiss={() => setIsPermissionPanelOpen(false)}
                previewService={permissionPreviewService}
                viewerEmail={previewViewerEmail}
              />
            </Stack>
          )}

          {selectedTab === "datascope" && (
            <Stack tokens={{ childrenGap: 16 }}>
              <AdmTabHeader
                title="Xem trước Phễu Lọc Phạm vi Dữ liệu"
                subtitle="Đánh giá phạm vi dữ liệu bằng các gán quyền ADM đã tải và dữ liệu mô phỏng."
                badgeText="Data Engine"
                iconName="Filter"
                actionText="Mở Bảng Phễu Lọc Dữ Liệu"
                actionIconName="Filter"
                onActionClick={() => setIsDataScopePanelOpen(true)}
              />
              <DataScopePreviewPanel
                isOpen={isDataScopePanelOpen}
                onDismiss={() => setIsDataScopePanelOpen(false)}
                assignments={assignmentVM.assignments}
              />
            </Stack>
          )}
        </div>
      </div>
    </PageLayout>
  );
};

export default AdmHubPage;
