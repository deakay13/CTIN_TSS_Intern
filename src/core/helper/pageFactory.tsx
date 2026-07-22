import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ICurrentUser } from "@core/models";
import { ENV_TSS_TICKET_NUMBER_PREFIX } from "@config/EnvConfig";
import { OnCallPage } from "@features/onCall";
import { OperationsDashboardPage } from "@features/operationsDashboard";
import {
  AssetsPage,
  SupportCategoriesPage,
  SupportProjectsPage,
} from "@features/supportCatalog";
import {
  createMockSupportAccess,
  createMockSlaPolicyCatalog,
  getMockAssets,
  getMockBusinessCalendars,
  getMockSlaPolicies,
  getMockSupportProjects,
  MockTicketDataSource,
  MockTicketCommands,
  MockTicketIntakeDataSource,
  MockSlaCalendarProvider,
} from "@features/supportMock";
import { SlaManagementPage } from "@features/supportSla";
import { StaffSkillsPage } from "@features/staffSkills";
import { SupportImportPage } from "@features/supportImport";
import { ListPage } from "@features/tickets/pages/listPage/ListPage";
import { TicketDetailRoutePage } from "@features/tickets/pages/detailPage/TicketDetailRoutePage";
import { TicketIntakePage } from "@features/tickets/pages/intakePage/TicketIntakePage";
import { useMockOperationsRuntime } from "@features/supportMock/viewmodels/useMockOperationsRuntime";
import {
  MockOperationsDashboardDataSource,
  MockSupportImportDataSource,
  MockStaffSkillDataSource,
  createMockSupportCatalog,
  getMockSupportImportSchemas,
  getMockSupportImportSources,
} from "@features/supportMock";
import type { IRouteElements } from "./routes_helper";

const mockTicketDataSource = new MockTicketDataSource();

export const usePageFactory = (
  _context: WebPartContext,
  currentUser: ICurrentUser,
): IRouteElements => {
  const access = React.useMemo(() => createMockSupportAccess(currentUser), [currentUser]);
  const supportProjects = React.useMemo(getMockSupportProjects, []);
  const assets = React.useMemo(getMockAssets, []);
  const slaPolicies = React.useMemo(getMockSlaPolicies, []);
  const slaPolicyCatalog = React.useMemo(createMockSlaPolicyCatalog, []);
  const slaCalendarProvider = React.useMemo(
    () => new MockSlaCalendarProvider(getMockBusinessCalendars()),
    [],
  );
  const ticketCommands = React.useMemo(
    () => new MockTicketCommands(mockTicketDataSource, slaPolicyCatalog, slaCalendarProvider),
    [slaCalendarProvider, slaPolicyCatalog],
  );
  const ticketIntakeDataSource = React.useMemo(() => new MockTicketIntakeDataSource(
    mockTicketDataSource,
    { numberPrefix: ENV_TSS_TICKET_NUMBER_PREFIX, supportProjects },
  ), [supportProjects]);
  const supportCatalog = React.useMemo(createMockSupportCatalog, []);
  const operationsDashboardDataSource = React.useMemo(
    () => new MockOperationsDashboardDataSource(mockTicketDataSource),
    [],
  );
  const supportImportDataSource = React.useMemo(() => new MockSupportImportDataSource(), []);
  const staffSkillDataSource = React.useMemo(() => new MockStaffSkillDataSource(), []);
  const importSchemas = React.useMemo(getMockSupportImportSchemas, []);
  const importSources = React.useMemo(getMockSupportImportSources, []);
  const operationsRuntime = useMockOperationsRuntime(mockTicketDataSource, access);
  const triageOptions = React.useMemo(() => slaPolicies
    .filter((policy) => policy.isActive)
    .map((policy) => {
      const project = supportProjects.find((candidate) => candidate.id === policy.supportProjectId);
      return {
        key: `${policy.supportProjectId}:${policy.severity}`,
        label: `${project ? `${project.code} · ${project.customerName}` : String(policy.supportProjectId)} · ${policy.severity}`,
        supportProjectId: policy.supportProjectId,
        severity: policy.severity,
      };
    }), [slaPolicies, supportProjects]);
  const assetOptions = React.useMemo(() => assets.map((asset) => ({
    id: asset.id,
    label: `${asset.assetCode} · ${asset.serialNumber}`,
    supportProjectId: asset.supportProjectId,
  })), [assets]);

  return React.useMemo(() => ({
    dashboard: <OperationsDashboardPage access={access} dataSource={operationsDashboardDataSource} />,
    tickets: <ListPage access={access} dataSource={mockTicketDataSource} />,
    ticketIntake: <TicketIntakePage
      dataSource={ticketIntakeDataSource}
      initialValues={{
        summary: "",
        requesterEmail: currentUser.email,
        source: "Portal",
        severity: "Medium",
        supportProjectId: undefined,
      }}
      supportProjects={supportProjects
        .filter((project) => project.isActive)
        .map((project) => ({ id: project.id, label: `${project.code} · ${project.customerName}` }))}
      onCreated={() => undefined}
    />,
    ticketDetail: <TicketDetailRoutePage
      dataSource={mockTicketDataSource.forAccess(access)}
      workflowActionFactory={(ticketId) => ({
        triageOptions,
        assetOptions,
        onTriage: (selection) => ticketCommands.triage({ ticketId, actor: access, ...selection }),
        onAssign: (assigneeEmail) => ticketCommands.assign({ ticketId, actor: access, assigneeEmail }),
        onChangeStatus: (status) => ticketCommands.changeStatus({ ticketId, actor: access, status }),
        onResolve: (resolutionSummary) => ticketCommands.resolve({ ticketId, actor: access, resolutionSummary }),
        onClose: (closureEvidence) => ticketCommands.close({ ticketId, actor: access, closureEvidence }),
      })}
      rmaOpenActionFactory={() => ({
        getOriginalSerialNumber: (assetId) => assets.find((asset) => asset.id === assetId)?.serialNumber,
        onOpen: (ticketId, assetId, originalSerialNumber, vendorCaseReference) =>
          operationsRuntime.openRma({
            ticketId,
            assetId,
            originalSerialNumber,
            vendorCaseReference,
          }),
      })}
    />,
    onCall: <OnCallPage
      rotations={operationsRuntime.onCallRotations}
      onSaveRotation={operationsRuntime.saveOnCallRotation}
    />,
    supportProjects: <SupportProjectsPage catalog={supportCatalog} />,
    assets: <AssetsPage
      catalog={supportCatalog}
      rmaCases={operationsRuntime.rmaCases}
      rmaEventsByCaseId={operationsRuntime.rmaEventsByCaseId}
      onTransitionRma={operationsRuntime.transitionRma}
    />,
    slaPolicies: <SlaManagementPage actor={access} catalog={slaPolicyCatalog} projects={supportProjects} />,
    supportCategories: <SupportCategoriesPage catalog={supportCatalog} />,
    staffSkills: <StaffSkillsPage dataSource={staffSkillDataSource} />,
    importReconciliation: <SupportImportPage schemas={importSchemas} sources={importSources} dataSource={supportImportDataSource} />,
  }), [
    access,
    assetOptions,
    assets,
    currentUser.email,
    importSchemas,
    importSources,
    operationsRuntime,
    operationsDashboardDataSource,
    slaPolicyCatalog,
    supportCatalog,
    supportImportDataSource,
    staffSkillDataSource,
    supportProjects,
    ticketCommands,
    ticketIntakeDataSource,
    triageOptions,
  ]);
};
