import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ICurrentUser } from "@core/models";
import { PageLayout } from "@core/ui/page/PageLayout";
import { OnCallPage } from "@features/onCall/pages/OnCallPage";
import { AssetsPage, SlaPoliciesPage, SupportProjectsPage } from "@features/supportCatalog";
import { ListPage } from "@features/tickets/pages/listPage/ListPage";
import type { ITicketQueueDataSource } from "@features/tickets/viewmodels/useTicketListVM";
import type { ISupportAccess } from "@features/supportAccess";
import type { IRouteElements } from "./routes_helper";

const createDenyByDefaultAccess = (currentUser: ICurrentUser): ISupportAccess => ({
  email: currentUser.email,
  displayName: currentUser.displayName,
  isActive: false,
  roles: [],
  permittedRegions: [],
  permittedSupportProjectIds: [],
  skillIds: [],
});

const ticketQueueShellDataSource: ITicketQueueDataSource = {
  loadQueue: async () => [],
};

export const usePageFactory = (
  context: WebPartContext,
  currentUser: ICurrentUser,
): IRouteElements => {
  const access = React.useMemo(() => createDenyByDefaultAccess(currentUser), [currentUser]);

  return React.useMemo(() => ({
    dashboard: <PageLayout title="Điều hành HTKT" description="Dữ liệu điều hành sẽ được tải theo phạm vi truy cập."><div /></PageLayout>,
    tickets: <ListPage access={access} dataSource={ticketQueueShellDataSource} />,
    onCall: <OnCallPage />,
    supportProjects: <SupportProjectsPage />,
    assets: <AssetsPage />,
    slaPolicies: <SlaPoliciesPage />,
    staffSkills: <PageLayout title="Nhân sự và kỹ năng" description="Dữ liệu năng lực sẽ được tải theo phạm vi truy cập."><div /></PageLayout>,
    importReconciliation: <PageLayout title="Nhập và đối soát" description="Dữ liệu nhập sẽ được kiểm tra trước khi lưu."><div /></PageLayout>,
  }), [access, context]);
};
