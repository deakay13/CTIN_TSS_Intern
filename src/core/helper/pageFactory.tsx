import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ICurrentUser } from "@core/models";
import { OnCallPage } from "@features/onCall";
import { OperationsDashboardPage } from "@features/operationsDashboard";
import {
  AssetsPage,
  SupportCategoriesPage,
  SupportProjectsPage,
} from "@features/supportCatalog";
import { SlaManagementPage } from "@features/supportSla";
import { StaffSkillsPage } from "@features/staffSkills";
import { SupportOrganizationPage } from "@features/supportOrganization";
import { SupportImportPage } from "@features/supportImport";
import { useTssRuntime } from "@features/supportRuntime";
import { ListPage } from "@features/tickets/pages/listPage/ListPage";
import { TicketDetailRoutePage } from "@features/tickets/pages/detailPage/TicketDetailRoutePage";
import { TicketIntakeRoutePage } from "@features/tickets/pages/intakePage/TicketIntakeRoutePage";
import type { IRouteElements } from "./routes_helper";

export const usePageFactory = (
  _context: WebPartContext,
  currentUser: ICurrentUser,
): IRouteElements => {
  const runtime = useTssRuntime(currentUser);
  const {
    access,
    assets,
    importSchemas,
    importSources,
    operationsDashboardDataSource,
    operationsRuntime,
    slaPolicies,
    slaPolicyCatalog,
    staffSkillDataSource,
    supportCatalog,
    supportCategories,
    supportImportDataSource,
    supportOrganizationRepository,
    supportProjects,
    ticketCommands,
    ticketDataSource,
    ticketIntakeDataSource,
  } = runtime;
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
    tickets: <ListPage access={access} dataSource={ticketDataSource} />,
    ticketIntake: <TicketIntakeRoutePage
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
    />,
    ticketDetail: <TicketDetailRoutePage
      dataSource={ticketDataSource.forAccess(access)}
      workflowActionFactory={(ticketId) => ({
        triageOptions,
        categoryOptions: supportCategories
          .filter((category) => category.isActive)
          .map((category) => ({ id: category.id, label: `${category.code} · ${category.name}` })),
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
    supportOrganization: <SupportOrganizationPage actor={access} repository={supportOrganizationRepository} />,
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
    supportCategories,
    supportImportDataSource,
    supportOrganizationRepository,
    staffSkillDataSource,
    supportProjects,
    ticketCommands,
    ticketIntakeDataSource,
    triageOptions,
  ]);
};
