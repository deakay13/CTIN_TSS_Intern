import * as React from "react";
import { useSearchParams } from "react-router-dom";
import { MessageBar, MessageBarType, Stack } from "@fluentui/react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_DATA_SOURCE } from "@config/EnvConfig";
import { PageLayout } from "@core/ui";
import { AccessDenied } from "@core/ui/AccessDenied";
import { PageState } from "@core/ui/page/PageState";
import { useIsMobile } from "@core/hooks";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";
import { useAdmAccess } from "../../supportAccess/ui/AdmAccessContext";
import { formatSupportDataAccessMessage } from "@features/supportCore";

import { RoutingService } from "../services/RoutingService";
import { MockTeamScopeRepository } from "../repositories/MockTeamScopeRepository";
import { SharePointTeamScopeRepository } from "../repositories/SharePointTeamScopeRepository";
import { MockTeamScopeReferenceRepository } from "../repositories/MockTeamScopeReferenceRepository";
import { SharePointTeamScopeReferenceRepository } from "../repositories/SharePointTeamScopeReferenceRepository";
import { RoutingSimulatorViewModel } from "../ui/viewModels/RoutingSimulatorViewModel";
import { RoutingSimulatorPanel } from "../ui/components/RoutingSimulatorPanel";
import { TeamScopeReferenceService } from "../services/TeamScopeReferenceService";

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
import { ResponsivePivotHeader } from "../ui/components/ResponsivePivotHeader";
import { AdmTabHeader } from "../ui/components/AdmTabHeader";
import { AdmTaxonomyManagementPanel } from "../ui/components/AdmTaxonomyManagementPanel";
import { SharePointAdmTaxonomyRepository } from "../repositories/SharePointAdmTaxonomyRepository";
import { AdmTaxonomyRepositoryMock } from "../repositories/mocks/AdmTaxonomyRepositoryMock";
import { AdmTaxonomyService } from "../services/AdmTaxonomyService";
import { EmployeeCapabilityManagementPanel } from "../ui/components/EmployeeCapabilityManagementPanel";
import { SharePointEmployeeCapabilityRepository } from "../repositories/SharePointEmployeeCapabilityRepository";
import { EmployeeCapabilityRepositoryMock } from "../repositories/mocks/EmployeeCapabilityRepositoryMock";
import { EmployeeCapabilityService } from "../services/EmployeeCapabilityService";
import { TeamRoutingCapabilityGateway } from "../services/TeamRoutingCapabilityGateway";
import { TeamCapabilityWorkspace } from "../ui/components/TeamCapabilityWorkspace";
import {
  buildTeamCapabilitySearchParams,
  resolveTeamCapabilityLocation,
} from "../navigation/teamCapabilityNavigation";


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
import type { PermissionAssignment } from "../../supportAccess/domain/models";
import { SharePointDataScopePreviewRepository } from "../../supportAccess/repositories/SharePointDataScopePreviewRepository";
import { DataScopePreviewService } from "../../supportAccess/services/DataScopePreviewService";

const ADM_TAB_ITEMS = [
  { key: "employees", headerText: "Nhân sự TSS", itemIcon: "People" },
  { key: "teams", headerText: "Nhóm và năng lực", itemIcon: "Group" },
  { key: "taxonomy", headerText: "Danh mục chuyên môn", itemIcon: "BuildQueue" },
  { key: "rbac", headerText: "Ma trận Phân quyền", itemIcon: "Permissions" },
  { key: "datascope", headerText: "Phạm vi dữ liệu", itemIcon: "Filter" },
  { key: "routing", headerText: "Mô phỏng Định tuyến", itemIcon: "BranchMerge" },
];

export interface IAdmHubPageProps {
  runtime?: any;
  context?: WebPartContext;
  intakeEmailExclusionsPanel?: React.ReactNode;
}

interface IAdmHubMobileActionRegistrationProps {
  readonly ownerKey: string;
  readonly actions: readonly IMobileActionItem[];
}

const AdmHubMobileActionRegistration: React.FC<IAdmHubMobileActionRegistrationProps> = ({ ownerKey, actions }) => {
  useRegisterMobileActions(ownerKey, actions);
  return null;
};

export const AdmHubPage: React.FC<IAdmHubPageProps> = ({ runtime, context, intakeEmailExclusionsPanel }) => {
  const isMobile = useIsMobile();
  const {
    isLoading: isAccessLoading,
    error: accessError,
    access,
    reload: reloadAccess,
  } = useAdmAccess();
  const [searchParams, setSearchParams] = useSearchParams();
  const teamCapabilityLocation = resolveTeamCapabilityLocation(searchParams);
  const selectedTab = teamCapabilityLocation.selectedTab;
  const selectedTeamCapabilityView = teamCapabilityLocation.selectedView;

  React.useEffect(() => {
    if (teamCapabilityLocation.normalizedSearchParams) {
      setSearchParams(teamCapabilityLocation.normalizedSearchParams, { replace: true });
    }
  }, [setSearchParams, teamCapabilityLocation.normalizedSearchParams]);

  const isSharePointLive = Boolean(context && String(ENV_TSS_DATA_SOURCE).toLowerCase() === 'sharepoint');

  const employeeCapabilityRepository = React.useMemo(
    () => isSharePointLive && context
      ? new SharePointEmployeeCapabilityRepository(context)
      : new EmployeeCapabilityRepositoryMock(),
    [context, isSharePointLive],
  );

  const employeeCapabilityService = React.useMemo(
    () => new EmployeeCapabilityService(employeeCapabilityRepository, access),
    [access, employeeCapabilityRepository],
  );

  const { teamVM, employeeVM, service, scopeReferenceService } = React.useMemo(() => {
    const employeeRepo = isSharePointLive && context
      ? new SharePointTssEmployeeRepository(context)
      : new TssEmployeeRepositoryMock();
    const teamRepo = isSharePointLive && context
      ? new SharePointSupportTeamRepository(context)
      : new SupportTeamRepositoryMock();
    const hrmRepo = isSharePointLive && context
      ? new SharePointHrmReadRepository(context)
      : new HrmReadRepositoryMock();
    const service = new SupportOrganizationService(employeeRepo, teamRepo, hrmRepo, access);

    const scopeRepo = isSharePointLive && context
      ? new SharePointTeamScopeRepository(context)
      : new MockTeamScopeRepository();
    const referenceRepo = isSharePointLive && context
      ? new SharePointTeamScopeReferenceRepository(context)
      : new MockTeamScopeReferenceRepository();
    const scopeReferenceService = new TeamScopeReferenceService(referenceRepo);
    const routingCapabilityGateway = new TeamRoutingCapabilityGateway(
      teamRepo,
      employeeRepo,
      employeeCapabilityRepository,
    );
    const routingService = new RoutingService(scopeRepo, teamRepo, scopeReferenceService, routingCapabilityGateway);
    const tVM = new SupportTeamViewModel(service, routingService, scopeRepo, access, employeeCapabilityService);
    const eVM = new TssEmployeeViewModel(service);
    return { teamVM: tVM, employeeVM: eVM, service, scopeReferenceService };
  }, [access, context, employeeCapabilityRepository, employeeCapabilityService, isSharePointLive]);

  const routingVM = React.useMemo(() => {
    const teamRepo = isSharePointLive && context
      ? new SharePointSupportTeamRepository(context)
      : new SupportTeamRepositoryMock();
    const scopeRepo = isSharePointLive && context
      ? new SharePointTeamScopeRepository(context)
      : new MockTeamScopeRepository();
    const referenceRepo = isSharePointLive && context
      ? new SharePointTeamScopeReferenceRepository(context)
      : new MockTeamScopeReferenceRepository();
    const scopeReferenceService = new TeamScopeReferenceService(referenceRepo);
    const employeeRepo = isSharePointLive && context
      ? new SharePointTssEmployeeRepository(context)
      : new TssEmployeeRepositoryMock();
    const capabilityRepo = isSharePointLive && context
      ? new SharePointEmployeeCapabilityRepository(context)
      : new EmployeeCapabilityRepositoryMock();
    const routingCapabilityGateway = new TeamRoutingCapabilityGateway(teamRepo, employeeRepo, capabilityRepo);
    const routingService = new RoutingService(
      scopeRepo,
      teamRepo,
      scopeReferenceService,
      routingCapabilityGateway,
    );
    return new RoutingSimulatorViewModel(routingService, access, scopeReferenceService);
  }, [access, context, isSharePointLive]);

  const taxonomyService = React.useMemo(() => {
    const repository = isSharePointLive && context
      ? new SharePointAdmTaxonomyRepository(context)
      : new AdmTaxonomyRepositoryMock();
    return new AdmTaxonomyService(repository, access);
  }, [access, context, isSharePointLive]);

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
    const vm = new PermissionAssignmentViewModel(assignR, setR, service, access);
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
  }, [access, context, isSharePointLive]);

  const previewViewerEmail = context?.pageContext.user.email || runtime?.currentUser?.email || '';

  const dataScopeCatalogProvider = React.useMemo(
    () => isSharePointLive && context
      ? new SharePointDataScopeCatalogSearchProvider(context)
      : new MockDataScopeCatalogSearchProvider(),
    [context, isSharePointLive],
  );

  const dataScopePreviewService = React.useMemo(
    () => isSharePointLive && context
      ? new DataScopePreviewService(new SharePointDataScopePreviewRepository(context))
      : undefined,
    [context, isSharePointLive],
  );

  const [isRoutingPanelOpen, setIsRoutingPanelOpen] = React.useState(false);
  const [isPermissionPanelOpen, setIsPermissionPanelOpen] = React.useState(false);
  const [isCatalogModalOpen, setIsCatalogModalOpen] = React.useState(false);
  const [isDataScopePanelOpen, setIsDataScopePanelOpen] = React.useState(false);
  const [initialDataScopeAssignmentId, setInitialDataScopeAssignmentId] =
    React.useState<number | string | undefined>(undefined);
  const dataScopePreviewFocusTarget = React.useRef<HTMLElement | null>(null);
  const [refreshTrigger, setRefreshTrigger] = React.useState(0);
  const [teamSuggestionState, setTeamSuggestionState] =
    React.useState<TeamSuggestionState>("loading");

  const isEmailExclusionsPage = selectedTab === "intake-email-exclusions";
  const canAccessIntakeEmailExclusions = Boolean(
    isEmailExclusionsPage && intakeEmailExclusionsPanel && access.canManageEmailExclusions,
  );

  const admTabItems = React.useMemo(() => ADM_TAB_ITEMS.filter((item) => {
    switch (item.key) {
      case 'employees': return access.canReadEmployees || access.canSynchronizeEmployees;
      case 'teams': return access.canManageTeams;
      case 'taxonomy': return access.canManageTeams;
      case 'rbac': return access.canManageRoles || access.canPreviewPermissions;
      case 'datascope': return access.canPreviewPermissions;
      case 'routing': return access.canEvaluateRouting;
      default: return false;
    }
  }), [access]);

  const selectAdmTab = React.useCallback((tab: string): void => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    if (tab !== 'teams') next.delete('view');
    setSearchParams(next);
  }, [searchParams, setSearchParams]);

  React.useEffect(() => {
    if (
      admTabItems.length > 0
      && !admTabItems.some((item) => item.key === selectedTab)
      && !canAccessIntakeEmailExclusions
    ) {
      const currentTab = searchParams.get("tab");
      if (currentTab !== admTabItems[0].key) {
        // The sidebar owns tab navigation; invalid or unavailable tabs fall back to the first allowed tab.
        setSearchParams({ tab: admTabItems[0].key }, { replace: true });
      }
    }
  }, [admTabItems, canAccessIntakeEmailExclusions, searchParams, selectedTab, setSearchParams]);


  const handleOpenDataScopePreview = React.useCallback((assignment?: PermissionAssignment): void => {
    const activeElement = typeof document !== 'undefined' ? document.activeElement : null;
    dataScopePreviewFocusTarget.current = activeElement
      && typeof HTMLElement !== 'undefined'
      && activeElement instanceof HTMLElement
      ? activeElement
      : null;
    setInitialDataScopeAssignmentId(assignment?.id);
    setIsDataScopePanelOpen(true);
  }, []);

  const handleDismissDataScopePreview = React.useCallback((): void => {
    setIsDataScopePanelOpen(false);
    setInitialDataScopeAssignmentId(undefined);
  }, []);

  const dynamicUserSuggestions = React.useMemo(() => {
    if (!employeeVM.employees || employeeVM.employees.length === 0) return undefined;
    return employeeVM.employees.map((emp) => ({
      name: emp.displayName || emp.employeeId,
      key: emp.email || emp.upn || emp.employeeId,
      title: emp.jobTitle && !emp.jobTitle.startsWith('TK')
        ? emp.jobTitle
        : emp.region
        ? `Khu vực: ${emp.region}`
        : '',
      imageUrl: (emp.email || emp.upn) ? `/_layouts/15/userphoto.aspx?size=M&accountname=${encodeURIComponent(emp.email || emp.upn)}` : undefined,
    }));
  }, [employeeVM.employees]);

  const dynamicTeamSuggestions = React.useMemo(() => {
    return teamVM.assignableTeams.map((t) => ({
      name: t.teamName,
      key: t.teamCode,
      title: t.region ? `Khu vực: ${t.region}` : 'Mã Đội HTKT',
    }));
  }, [teamVM, refreshTrigger]);

  const resolvePrincipalName = React.useCallback((key: string, type: string) => {
    if (type === "User" && dynamicUserSuggestions) {
      const match = dynamicUserSuggestions.find((s) => s.key === key);
      return match ? match.name : undefined;
    }
    if (type === "SupportTeam" && dynamicTeamSuggestions) {
      const match = dynamicTeamSuggestions.find((s) => s.key === key);
      return match ? match.name : undefined;
    }
    return undefined;
  }, [dynamicUserSuggestions, dynamicTeamSuggestions]);

  const reloadTeamSuggestions = React.useCallback(async (): Promise<void> => {
    setTeamSuggestionState("loading");
    await teamVM.loadData();

    console.log(
      "[DEBUG_TEAM_SUGGESTIONS]",
      JSON.stringify({
        totalTeamsLoaded: teamVM.teams.length,
        assignableTeamsLength: teamVM.assignableTeams.length,
        errorMessage: teamVM.errorMessage,
        teams: teamVM.teams.map(t => ({ id: t.id, code: t.teamCode, name: t.teamName, status: t.status }))
      }, null, 2)
    );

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

    const isEdit = params.id !== undefined && params.id !== null;
    let success = false;
    if (isEdit) {
      success = await assignmentVM.updateAssignment({
        id: params.id!,
        permissionSetId: params.permissionSetId,
        permissionSetCode: params.permissionSetCode,
        dataScopeJson: params.dataScopeJson,
      });
    } else if (params.principalType === "User") {
      const bulkResult = await assignmentVM.createAssignments(
        params.principalKeys && params.principalKeys.length > 0
          ? params.principalKeys
          : [principalKey],
        {
          principalType: params.principalType,
          permissionSetId: params.permissionSetId,
          permissionSetCode: params.permissionSetCode,
          dataScopeJson: params.dataScopeJson,
        },
      );
      success = bulkResult.createdCount + bulkResult.reactivatedCount > 0;
    } else {
      success = await assignmentVM.createAssignment({ ...params, principalKey });
    }
    setRefreshTrigger((previous) => previous + 1);
    return success
      ? { success: true }
      : {
          success: false,
          message: assignmentVM.errorMessage || (isEdit ? "Không thể cập nhật gán quyền." : "Không thể tạo gán quyền mới."),
        };
  }, [assignmentVM, teamVM]);

  React.useEffect(() => {
    if ((selectedTab === "rbac" || selectedTab === "datascope" || selectedTab === "employees") && access.canManageRoles) {
      void assignmentVM.loadData().then(() =>
        setRefreshTrigger((previous) => previous + 1)
      );
    } else if (
      (selectedTab === "employees" && (access.canReadEmployees || access.canSynchronizeEmployees)) ||
      (selectedTab === "teams" && access.canManageTeams)
    ) {
      if (assignmentVM.permissionSets.length === 0) {
        void assignmentVM.loadPermissionSetsOnly().then(() =>
          setRefreshTrigger((previous) => previous + 1)
        );
      }
    }
    
    if (selectedTab === "rbac" && access.canManageRoles) {
      void reloadTeamSuggestions();
      if (!employeeVM.employees || employeeVM.employees.length === 0) {
        void employeeVM.loadEmployees().then(() =>
          setRefreshTrigger((previous) => previous + 1)
        );
      }
    }
  }, [access, assignmentVM, employeeVM, selectedTab]);

  const mobileActions = React.useMemo<readonly IMobileActionItem[]>(() => {
    if (selectedTab === "teams" && selectedTeamCapabilityView === "teams") {
      return [{
        id: "adm:teams:create",
        label: "Thêm đội HTKT mới",
        iconName: "Add",
        intent: "primary",
        visible: access.canManageTeams,
        onInvoke: () => teamVM.createNewTeam(),
        ariaLabel: "Thêm đội hỗ trợ kỹ thuật mới",
      }];
    }
    if (selectedTab === "employees") {
      return [{
        id: "adm:employees:sync",
        label: "Đồng bộ HRM",
        iconName: "Sync",
        intent: "primary",
        visible: access.canSynchronizeEmployees,
        onInvoke: () => employeeVM.synchronizeTssEmployees(),
        ariaLabel: "Đồng bộ nhân sự từ HRM",
      }];
    }
    if (selectedTab === "routing") {
      return [{
        id: "adm:routing:open",
        label: "Mở bảng mô phỏng",
        iconName: "BranchMerge",
        intent: "primary",
        visible: access.canEvaluateRouting,
        onInvoke: () => setIsRoutingPanelOpen(true),
        ariaLabel: "Mở bảng mô phỏng định tuyến",
      }];
    }
    if (selectedTab === "rbac") {
      return [
        {
          id: "adm:rbac:create",
          label: "Gán quyền mới",
          iconName: "Add",
          intent: "primary",
          visible: access.canManageRoles,
          onInvoke: () => assignmentVM.openCreateDialog(),
          ariaLabel: "Gán quyền mới",
        },
        {
          id: "adm:rbac:catalog",
          label: "Quản lý tập quyền",
          iconName: "Shield",
          visible: access.canManageRoles,
          onInvoke: () => setIsCatalogModalOpen(true),
          ariaLabel: "Mở danh mục tập quyền",
        },
        {
          id: "adm:rbac:preview",
          label: "Xem trước phân quyền",
          iconName: "Permissions",
          visible: access.canPreviewPermissions,
          onInvoke: () => setIsPermissionPanelOpen(true),
          ariaLabel: "Xem trước phân quyền",
        },
      ];
    }
    return [];
  }, [access, assignmentVM, employeeVM, selectedTab, selectedTeamCapabilityView, teamVM]);

  if (isAccessLoading) {
    return (
      <PageState 
        kind="loading" 
        message="Đang kiểm tra phân quyền Quản trị hệ thống..." 
      />
    );
  }

  if (accessError) {
    return (
      <PageState
        kind="error"
        message={accessError}
        action={{ label: "Thử lại", onClick: reloadAccess }}
      />
    );
  }

  if (!access.hasAnyAccess) {
    return (
      <AccessDenied
        resourceCode="ADM"
        message={formatSupportDataAccessMessage("Quản trị hệ thống")}
      />
    );
  }

  return (
    <PageLayout
      title={isEmailExclusionsPage ? "Quy tắc loại trừ email" : "Quản trị hệ thống"}
      description={isEmailExclusionsPage
        ? "Quản lý các địa chỉ email và tên miền không được tiếp nhận vào hệ thống."
        : "Quản lý nhân sự, nhóm HTKT, cấu hình định tuyến ticket, tập quyền RBAC và phễu lọc phạm vi dữ liệu."}
    >
      {selectedTab !== "taxonomy"
        && selectedTab !== "intake-email-exclusions"
        && !(selectedTab === "teams" && selectedTeamCapabilityView === "capabilities")
        && (
        <AdmHubMobileActionRegistration ownerKey={`adm:${selectedTab}`} actions={mobileActions} />
      )}
      <div
        style={{
          background: "#ffffff",
          borderRadius: "10px",
          border: "1px solid #e2e8f0",
          boxShadow: "0 1px 3px rgba(0, 0, 0, 0.04)",
          overflow: "hidden",
        }}
      >
        {!isEmailExclusionsPage && (
          <ResponsivePivotHeader
            selectedKey={selectedTab}
            items={admTabItems}
            onSelectTab={selectAdmTab}
          />
        )}
        <div style={{ padding: isMobile ? "12px 10px" : "16px 20px" }}>
          {selectedTab === "employees" && (
            <TssEmployeeListPanel 
               viewModel={employeeVM}
            />
          )}

          {selectedTab === "teams" && (
            <TeamCapabilityWorkspace
              selectedView={selectedTeamCapabilityView}
              onViewChange={(view) => {
                setSearchParams(buildTeamCapabilitySearchParams(searchParams, view));
              }}
              teams={(
                <SupportTeamMasterDetailPanel
                  context={context}
                  scopeReferenceService={scopeReferenceService}
                  canManageRouting={access.canManageRouting}
                  viewModel={teamVM}
                  employeeViewModel={employeeVM}
                  employeeCapabilityService={employeeCapabilityService}
                  permissionSets={assignmentVM.permissionSets}
                />
              )}
              capabilities={(
                <EmployeeCapabilityManagementPanel
                  context={context}
                  service={employeeCapabilityService}
                  mobileActionOwnerKey="adm:teams:capabilities"
                />
              )}
            />
          )}

          {selectedTab === "taxonomy" && (
            <AdmTaxonomyManagementPanel context={context} service={taxonomyService} />
          )}

          {selectedTab === "intake-email-exclusions" && intakeEmailExclusionsPanel}

          {selectedTab === "routing" && (
            <Stack tokens={{ childrenGap: 16 }}>
              <AdmTabHeader
                title="Mô phỏng Gợi ý Team"
                subtitle="Thử nghiệm thuật toán định tuyến tự động dựa trên trọng số ngữ cảnh Ticket."
                badgeText="Auto-Routing"
                iconName="BranchMerge"
                actionText={isMobile ? undefined : "Mở Bảng Mô Phỏng"}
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
              {access.canManageRoles && <>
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

              <PermissionAssignmentListTable
                assignments={assignmentVM.assignments}
                isLoading={assignmentVM.isLoading}
                resolvePrincipalName={resolvePrincipalName}
                onViewScope={handleOpenDataScopePreview}
                onOpenCatalogModal={() => setIsCatalogModalOpen(true)}
                onOpenPermissionPreview={() => setIsPermissionPanelOpen(true)}
                onEdit={(item) => {
                  if (!employeeVM.employees || employeeVM.employees.length === 0) {
                    void employeeVM.loadEmployees().then(() => setRefreshTrigger((prev) => prev + 1));
                  }
                  assignmentVM.openEditDialog(item);
                  setRefreshTrigger((prev) => prev + 1);
                }}
                onOpenCreateDialog={() => {
                  if (!employeeVM.employees || employeeVM.employees.length === 0) {
                    void employeeVM.loadEmployees().then(() => setRefreshTrigger((prev) => prev + 1));
                  }
                  assignmentVM.openCreateDialog();
                  setRefreshTrigger((prev) => prev + 1);
                }}
                onDeactivate={async (id) => {
                  const ok = await assignmentVM.deactivateAssignment(id);
                  const errMsg = assignmentVM.errorMessage;
                  if (!ok && errMsg) {
                    assignmentVM.errorMessage = null;
                  }
                  setRefreshTrigger((prev) => prev + 1);
                  return {
                    success: ok,
                    message: ok ? undefined : errMsg || "Không thể hủy kích hoạt bản ghi phân quyền",
                  };
                }}
              />

              <CreateAssignmentDialog
                isOpen={assignmentVM.isCreateDialogOpen}
                editingAssignment={assignmentVM.editingAssignment}
                prefillPrincipalKey={assignmentVM.prefillPrincipalKey}
                prefillPermissionSetCode={assignmentVM.prefillPermissionSetCode}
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
              </>}

              {!access.canManageRoles && (
                <AdmTabHeader
                  title="Xem trước quyền hiệu lực"
                  subtitle="Tra cứu quyền và phạm vi dữ liệu hiệu lực của người dùng theo các assignment đang hoạt động."
                  badgeText="Xem trước"
                  iconName="Permissions"
                  actionText={isMobile ? undefined : "Xem trước quyền"}
                  actionIconName="Permissions"
                  onActionClick={() => setIsPermissionPanelOpen(true)}
                />
              )}

            </Stack>
          )}

          {selectedTab === "datascope" && (
            <Stack tokens={{ childrenGap: 16 }}>
              <AdmTabHeader
                title="Xem trước Phễu Lọc Phạm vi Dữ liệu"
                subtitle="Đánh giá phạm vi dữ liệu bằng các gán quyền ADM đã tải và dữ liệu mô phỏng."
                badgeText="Data Engine"
                iconName="Filter"
                actionText={isMobile ? undefined : (access.canManageRoles ? "Mở Bảng Phễu Lọc Dữ Liệu" : "Xem trước quyền")}
                actionIconName={access.canManageRoles ? "Filter" : "Permissions"}
                onActionClick={() => access.canManageRoles ? handleOpenDataScopePreview() : setIsPermissionPanelOpen(true)}
              />
            </Stack>
          )}
        </div>
        {access.canManageRoles && <DataScopePreviewPanel
          isOpen={isDataScopePanelOpen}
          onDismiss={handleDismissDataScopePreview}
          assignments={assignmentVM.assignments}
          initialAssignmentId={initialDataScopeAssignmentId}
          defaultTestUserEmail={previewViewerEmail}
          focusTarget={dataScopePreviewFocusTarget.current}
          previewService={dataScopePreviewService}
          resolvePrincipalName={resolvePrincipalName}
        />}
        {access.canPreviewPermissions && <PermissionPreviewPanel
          isOpen={isPermissionPanelOpen}
          onDismiss={() => setIsPermissionPanelOpen(false)}
          previewService={permissionPreviewService}
          viewerEmail={previewViewerEmail}
          loadEmployees={async () => {
            const employees = await service.getAllTssEmployees();
            return employees.map((e: any) => ({
              displayName: e.displayName,
              email: e.upn || e.email,
              jobTitle: e.jobTitle
            }));
          }}
        />}
      </div>
    </PageLayout>
  );
};

export default AdmHubPage;
