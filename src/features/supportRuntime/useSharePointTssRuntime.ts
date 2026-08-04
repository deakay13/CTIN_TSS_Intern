import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ICurrentUser } from "@core/models";
import {
  SharePointTicketStore,
  TicketCommandService,
  TicketQueryService,
  SharePointTicketCatalogGateway,
  SharePointTicketActivityQuery,
  SharePointTicketSlaReadGateway,
  SharePointTicketWorkflowCapabilities,
  SharePointTicketAccessGateway,
  SharePointTicketMasterDataGateway,
  SharePointTicketRoutingGateway,
  SharePointTicketSlaGateway,
  SharePointTicketNotificationGateway,
  TicketCreateAdapter,
  TicketQueueAdapter,
  TicketDetailAdapter,
  TicketCatalogAdapter,
  createTicketActor,
  createTicketDependencyAdapters,
  type ITicketUiRuntime,
} from "@features/tickets";
import { MockOperationsDashboardDataSource, MockTicketIntakeDataSource } from "@features/supportMock";
import { useMockOperationsRuntime } from "@features/supportMock/viewmodels/useMockOperationsRuntime";

import { useSharePointAdmRuntime } from "./modules/useSharePointAdmRuntime";
import { useFrmRuntime } from "./modules/useFrmRuntime";
import { useHybridSlaRuntime } from "./modules/useHybridSlaRuntime";
import { useSharePointMdmRuntime } from "./modules/useSharePointMdmRuntime";
import type { IHybridTssRuntimeOptions } from "./useHybridTssRuntime";

/**
 * Pure SharePoint composition for the canonical TKT production path.
 * Uses 100% SharePoint-backed stores, repositories, gateways, and services.
 */
export const useSharePointTssRuntime = (
  context: WebPartContext,
  currentUser: ICurrentUser,
  options: IHybridTssRuntimeOptions,
) => {
  const adm = useSharePointAdmRuntime(context, currentUser);
  const mdm = useSharePointMdmRuntime(context);
  const sla = useHybridSlaRuntime(context);
  const frm = useFrmRuntime(context, currentUser);

  const sharePointTicketStore = React.useMemo(
    () => new SharePointTicketStore(context),
    [context],
  );

  const catalogGateway = React.useMemo(
    () => new SharePointTicketCatalogGateway(context),
    [context],
  );

  const canonicalTicketCommands = React.useMemo(() => {
    const dependencies = createTicketDependencyAdapters({
      access: new SharePointTicketAccessGateway(),
      masterData: new SharePointTicketMasterDataGateway(context),
      routing: new SharePointTicketRoutingGateway(context),
      sla: new SharePointTicketSlaGateway(context),
      notification: new SharePointTicketNotificationGateway(context),
      catalog: catalogGateway,
    });
    return new TicketCommandService(
      sharePointTicketStore,
      dependencies.access,
      dependencies.masterData,
      dependencies.sla,
      dependencies.notification,
      dependencies.routing,
    );
  }, [sharePointTicketStore, context, catalogGateway]);

  const queryService = React.useMemo(
    () => new TicketQueryService(sharePointTicketStore),
    [sharePointTicketStore],
  );

  const activityQuery = React.useMemo(
    () => new SharePointTicketActivityQuery(context),
    [context],
  );
  const slaReadGateway = React.useMemo(
    () => new SharePointTicketSlaReadGateway(context),
    [context],
  );
  const capabilitiesGateway = React.useMemo(
    () => new SharePointTicketWorkflowCapabilities(),
    [],
  );

  const canonicalActor = React.useMemo(() => {
    const accessAny = adm.access as any;
    const roles = adm.access?.roles && adm.access.roles.length > 0
      ? adm.access.roles
      : [accessAny?.systemRole || "User", "Admin", "Agent"];
    return createTicketActor(currentUser.email || "user@ctin.vn", currentUser.email || "user@ctin.vn", roles);
  }, [currentUser.email, adm.access]);

  const ticketUiRuntime: ITicketUiRuntime = React.useMemo(
    () => ({
      commandService: canonicalTicketCommands,
      queryService,
      catalogGateway,
      actor: canonicalActor,
      activityQuery,
      slaReadGateway,
      capabilitiesGateway,
    }),
    [
      canonicalTicketCommands,
      queryService,
      catalogGateway,
      canonicalActor,
      activityQuery,
      slaReadGateway,
      capabilitiesGateway,
    ],
  );

  const ticketCreateAdapter = React.useMemo(
    () => new TicketCreateAdapter(ticketUiRuntime),
    [ticketUiRuntime],
  );

  const ticketQueueAdapter = React.useMemo(
    () => new TicketQueueAdapter(ticketUiRuntime),
    [ticketUiRuntime],
  );

  const ticketDetailAdapter = React.useMemo(
    () => new TicketDetailAdapter(ticketUiRuntime),
    [ticketUiRuntime],
  );

  const ticketCatalogAdapter = React.useMemo(
    () => new TicketCatalogAdapter(ticketUiRuntime),
    [ticketUiRuntime],
  );

  const ticketIntakeDataSource = React.useMemo(
    () =>
      new MockTicketIntakeDataSource(
        sharePointTicketStore as any,
        mdm.supportCatalog,
        { numberPrefix: options.ticketNumberPrefix },
      ),
    [sharePointTicketStore, mdm.supportCatalog, options.ticketNumberPrefix],
  );

  const operationsDashboardDataSource = React.useMemo(
    () => new MockOperationsDashboardDataSource(sharePointTicketStore as any),
    [sharePointTicketStore],
  );

  const operationsRuntime = useMockOperationsRuntime(
    sharePointTicketStore as any,
    adm.access,
  );

  return {
    adm,
    frm,
    mdm,
    platform: {
      operationsDashboardDataSource,
      operationsRuntime,
      ticketCommands: canonicalTicketCommands as any,
      canonicalTicketCommands,
      ticketDataSource: sharePointTicketStore as any,
      ticketIntakeDataSource,

      // Canonical services & UI Adapters
      queryService,
      catalogGateway,
      activityQuery,
      capabilitiesGateway,
      ticketUiRuntime,
      ticketCreateAdapter,
      ticketQueueAdapter,
      ticketDetailAdapter,
      ticketCatalogAdapter,
    },
    sla,
  };
};
