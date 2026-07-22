import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ICurrentUser } from "@core/models";
import { ENV_TSS_TICKET_NUMBER_PREFIX } from "@config/EnvConfig";
import { PageLayout } from "@core/ui/page/PageLayout";
import { OnCallPage } from "@features/onCall/pages/OnCallPage";
import {
  AssetsPage,
  SupportCategoriesPage,
  SupportProjectsPage,
} from "@features/supportCatalog";
import {
  createMockSupportAccess,
  createMockSlaPolicyCatalog,
  getMockAssets,
  getMockOnCallRotations,
  getMockSupportCategories,
  getMockSupportProjects,
  MockTicketDataSource,
  MockTicketCommands,
  MockTicketIntakeDataSource,
} from "@features/supportMock";
import { SlaManagementPage } from "@features/supportSla";
import { ListPage } from "@features/tickets/pages/listPage/ListPage";
import { TicketDetailRoutePage } from "@features/tickets/pages/detailPage/TicketDetailRoutePage";
import { TicketIntakePage } from "@features/tickets/pages/intakePage/TicketIntakePage";
import type { IRouteElements } from "./routes_helper";

const mockTicketDataSource = new MockTicketDataSource();

export const usePageFactory = (
  _context: WebPartContext,
  currentUser: ICurrentUser,
): IRouteElements => {
  const access = React.useMemo(() => createMockSupportAccess(currentUser), [currentUser]);
  const supportProjects = React.useMemo(getMockSupportProjects, []);
  const assets = React.useMemo(getMockAssets, []);
  const slaPolicyCatalog = React.useMemo(createMockSlaPolicyCatalog, []);
  const ticketCommands = React.useMemo(
    () => new MockTicketCommands(mockTicketDataSource, slaPolicyCatalog),
    [slaPolicyCatalog],
  );
  const ticketIntakeDataSource = React.useMemo(() => new MockTicketIntakeDataSource(
    mockTicketDataSource,
    { numberPrefix: ENV_TSS_TICKET_NUMBER_PREFIX, supportProjects },
  ), [supportProjects]);
  const categories = React.useMemo(getMockSupportCategories, []);
  const onCallRotations = React.useMemo(getMockOnCallRotations, []);

  return React.useMemo(() => ({
    dashboard: <PageLayout title="Điều hành HTKT" description="Đang sử dụng bộ dữ liệu JSON mô phỏng; có thể thay bằng nguồn SharePoint qua cấu hình."><div /></PageLayout>,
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
        onAssign: (assigneeEmail) => ticketCommands.assign({ ticketId, actor: access, assigneeEmail }),
        onChangeStatus: (status) => ticketCommands.changeStatus({ ticketId, actor: access, status }),
        onResolve: (resolutionSummary) => ticketCommands.resolve({ ticketId, actor: access, resolutionSummary }),
        onClose: (closureEvidence) => ticketCommands.close({ ticketId, actor: access, closureEvidence }),
      })}
    />,
    onCall: <OnCallPage rotations={onCallRotations} />,
    supportProjects: <SupportProjectsPage projects={supportProjects} />,
    assets: <AssetsPage assets={assets} />,
    slaPolicies: <SlaManagementPage actor={access} catalog={slaPolicyCatalog} projects={supportProjects} />,
    supportCategories: <SupportCategoriesPage categories={categories} />,
    staffSkills: <PageLayout title="Nhân sự và kỹ năng" description="Dữ liệu năng lực sẽ được tải theo phạm vi truy cập."><div /></PageLayout>,
    importReconciliation: <PageLayout title="Nhập và đối soát" description="Dữ liệu nhập sẽ được kiểm tra trước khi lưu."><div /></PageLayout>,
  }), [access, assets, categories, currentUser.email, onCallRotations, slaPolicyCatalog, supportProjects, ticketCommands, ticketIntakeDataSource]);
};
