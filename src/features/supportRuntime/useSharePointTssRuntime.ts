import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ICurrentUser } from "@core/models";
import type { ISupportAccess } from "@features/supportAccess";
import SharePointTicketStore from "@features/tickets/adapters/sharepointAdapter/SharePointTicketStore";
import {
  TicketCreateAdapter,
  TicketQueueAdapter,
  TicketDetailAdapter,
  TicketCatalogAdapter,
  type ITicketUiRuntime,
} from "@features/tickets/adapters/TicketUiAdapters";
import {
  SharePointTicketAccessGateway,
  SharePointTicketMasterDataGateway,
  SharePointTicketNotificationGateway,
  SharePointTicketRoutingGateway,
  SharePointTicketSlaGateway,
  SharePointTicketAttachmentGateway,
} from "@features/tickets/adapters/sharepointAdapter/SharePointTicketDependencyAdapters";
import { SharePointTicketActivityQuery } from "@features/tickets/adapters/sharepointAdapter/SharePointTicketActivityQuery";
import { SharePointTicketCatalogGateway } from "@features/tickets/adapters/sharepointAdapter/SharePointTicketCatalogGateway";
import { SharePointTicketWorkflowCapabilities } from "@features/tickets/adapters/sharepointAdapter/SharePointTicketWorkflowCapabilities";
import { TicketCommandService } from "@features/tickets/services/TicketCommandService";
import TicketNumberService from "@features/tickets/services/TicketNumberService";
import { TicketQueryService } from "@features/tickets/services/TicketQueryService";
import type { ITicketActor, ITicketReadModel, ITicketSlaSnapshot } from "@features/tickets/contracts/ITicketContracts";
import type { ITicketClosureFormGateway, ITicketSlaGateway } from "@features/tickets/contracts/ITicketDependencyGateways";
import { FrmTicketClosureFormGateway } from "@features/dynamicForms/adapters/FrmTicketClosureFormGateway";
import { MockOperationsDashboardDataSource, MockTicketDataSource, MockTicketIntakeDataSource } from "@features/supportMock";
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

  // These mock-backed objects are retained only for non-TKT platform routes.
  // The TKT pages below use ticketUiRuntime and never consume this source.
  const nonTktMockTicketDataSource = React.useMemo(
    () => new MockTicketDataSource(),
    [],
  );

  const catalogGateway = React.useMemo(
    () => new SharePointTicketCatalogGateway(context),
    [context],
  );
  const attachmentGateway = React.useMemo(
    () => new SharePointTicketAttachmentGateway(context),
    [context],
  );

  const ticketAccessGateway = React.useMemo(
    () => new SharePointTicketAccessGateway(context),
    [context],
  );
  const [ticketAccessProfile, setTicketAccessProfile] = React.useState({
    email: currentUser.email || "",
    displayName: currentUser.displayName || "",
    isActive: false,
    roles: [] as readonly string[],
    permittedRegions: [] as readonly string[],
    permittedSupportProjectIds: [] as readonly number[],
    skillIds: [] as readonly number[],
  });
  const [ticketAccessError, setTicketAccessError] = React.useState<string | undefined>();

  React.useEffect(() => {
    let disposed = false;
    setTicketAccessError(undefined);
    void ticketAccessGateway.getAccess(currentUser.email || "")
      .then((access) => {
        if (!disposed) setTicketAccessProfile(access);
      })
      .catch((error) => {
        if (!disposed) {
          setTicketAccessError(error instanceof Error ? error.message : String(error));
          setTicketAccessProfile((previous) => ({ ...previous, isActive: false, roles: [] }));
        }
      });
    return () => { disposed = true; };
  }, [currentUser.email, ticketAccessGateway]);

  const ticketAccess = React.useMemo<ISupportAccess>(() => ({
    email: ticketAccessProfile.email,
    displayName: ticketAccessProfile.displayName,
    isActive: ticketAccessProfile.isActive,
    roles: ticketAccessProfile.roles as ISupportAccess["roles"],
    permittedRegions: ticketAccessProfile.permittedRegions as ISupportAccess["permittedRegions"],
    permittedSupportProjectIds: ticketAccessProfile.permittedSupportProjectIds,
    skillIds: ticketAccessProfile.skillIds,
  }), [ticketAccessProfile]);

  // Keep the configuration/preview gateway separate from the TKT lifecycle
  // gateway.  Ticket commands must go through the SLA facade so policy
  // resolution and snapshot persistence stay in the SLA feature.
  const ticketSlaConfigurationGateway = React.useMemo(
    () => new SharePointTicketSlaGateway(context),
    [context],
  );
  const ticketSlaGateway = React.useMemo<ITicketSlaGateway & {
    validateConfiguration?(ticket: ITicketReadModel): Promise<ITicketSlaSnapshot>;
    get(ticketId: number): Promise<ITicketSlaSnapshot | undefined>;
  }>(() => {
    const gateway = sla.slaTicketGateway;
    if (!gateway) {
      throw new Error("SLA ticket gateway is not configured for the SharePoint runtime.");
    }

    return {
      validateConfiguration: (ticket) => gateway.validateConfiguration({
        id: ticket.id,
        ticketCode: ticket.ticketCode,
        projectId: ticket.projectId,
        severityId: ticket.severityId,
        priority: ticket.priority,
        ticketType: ticket.ticketType,
        createdAt: ticket.createdAt,
      }) as Promise<ITicketSlaSnapshot>,
      start: async (ticket) => gateway.start({
        id: ticket.id,
        ticketCode: ticket.ticketCode,
        projectId: ticket.projectId,
        severityId: ticket.severityId,
        priority: ticket.priority,
        ticketType: ticket.ticketType,
        createdAt: ticket.createdAt,
      }),
      get: (ticketId) => gateway.get(ticketId) as Promise<ITicketSlaSnapshot | undefined>,
      signalMilestone: (ticketId, milestone, occurredAt) =>
        gateway.signalMilestone(ticketId, milestone, occurredAt),
      pause: (ticketId, reason, occurredAt) =>
        gateway.pause(ticketId, reason, occurredAt),
      resume: (ticketId, occurredAt) =>
        gateway.resume(ticketId, occurredAt),
    };
  }, [sla.slaTicketGateway]);

  const closureFormGateway = React.useMemo<ITicketClosureFormGateway | undefined>(() => {
    if (frm.status !== "ready" || !frm.services) return undefined;
    return new FrmTicketClosureFormGateway(
      frm.services.runtimeService,
      frm.services.responseService,
    );
  }, [frm.services, frm.status]);

  const canonicalTicketCommands = React.useMemo(() => {
    const masterData = new SharePointTicketMasterDataGateway(context);
    const routing = new SharePointTicketRoutingGateway(context);
    const notification = new SharePointTicketNotificationGateway(context);
    return new TicketCommandService(
      sharePointTicketStore,
      ticketAccessGateway,
      masterData,
      ticketSlaGateway,
      notification,
      routing,
      undefined,
      closureFormGateway,
      undefined,
      new TicketNumberService(sharePointTicketStore),
    );
  }, [sharePointTicketStore, context, ticketAccessGateway, ticketSlaGateway, closureFormGateway]);

  const queryService = React.useMemo(
    () => new TicketQueryService(sharePointTicketStore, ticketAccessGateway),
    [sharePointTicketStore, ticketAccessGateway],
  );

  const activityQuery = React.useMemo(
    () => new SharePointTicketActivityQuery(context),
    [context],
  );
  const slaReadGateway = ticketSlaGateway;
  const capabilitiesGateway = React.useMemo(
    () => {
      const base = new SharePointTicketWorkflowCapabilities(ticketAccessGateway);
      return {
        get: async (actor: ITicketActor, ticket: ITicketReadModel) => {
          const capabilities = await base.get(actor, ticket);
          const frmReady = frm.status === "ready" && !!closureFormGateway;
          return {
            ...capabilities,
            canResolve: Boolean(capabilities.canResolve) && frmReady,
            canClose: Boolean(capabilities.canClose) && frmReady,
            canApprove: Boolean(capabilities.canApprove) && frmReady,
          };
        },
      };
    },
    [closureFormGateway, frm.status, ticketAccessGateway],
  );

  const canonicalActor = React.useMemo(() => {
    const email = currentUser.email || "";
    const actor: ITicketActor = { userId: email, email, roles: ticketAccessProfile.roles };
    return actor;
  }, [currentUser.email, ticketAccessProfile.roles]);

  const ticketUiRuntime: ITicketUiRuntime = React.useMemo(
    () => ({
      commandService: canonicalTicketCommands,
      queryService,
      catalogGateway,
      actor: canonicalActor,
      activityQuery,
      slaReadGateway,
      capabilitiesGateway,
      closureFormGateway,
      attachmentGateway,
      slaConfigurationGateway: ticketSlaConfigurationGateway,
    }),
    [
      canonicalTicketCommands,
      queryService,
      catalogGateway,
      canonicalActor,
      activityQuery,
      slaReadGateway,
      capabilitiesGateway,
      closureFormGateway,
      attachmentGateway,
      ticketSlaConfigurationGateway,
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
        nonTktMockTicketDataSource,
        mdm.supportCatalog,
        { numberPrefix: options.ticketNumberPrefix },
      ),
    [nonTktMockTicketDataSource, mdm.supportCatalog, options.ticketNumberPrefix],
  );

  const operationsDashboardDataSource = React.useMemo(
    () => new MockOperationsDashboardDataSource(nonTktMockTicketDataSource),
    [nonTktMockTicketDataSource],
  );

  const operationsRuntime = useMockOperationsRuntime(
    nonTktMockTicketDataSource,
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
      ticketAccess,
      ticketAccessError,
    },
    sla,
  };
};
