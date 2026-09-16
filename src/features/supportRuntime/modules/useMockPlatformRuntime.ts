import * as React from "react";

import type { ICurrentUser } from "@core/models";
import {
  MockOperationsDashboardDataSource,
  MockTicketCommands,
  MockTicketDataSource,
  MockTicketIntakeDataSource,
} from "@features/supportMock";
import { useMockOperationsRuntime } from "@features/supportMock/viewmodels/useMockOperationsRuntime";
import type { MockAdmRuntime } from "./useMockAdmRuntime";
import type { MockMdmRuntime } from "./useMockMdmRuntime";
import type { MockSlaRuntime } from "./useMockSlaRuntime";
import {
  TicketCommandService,
  TicketQueryService,
  TicketCreateAdapter,
  TicketQueueAdapter,
  TicketDetailAdapter,
  TicketCatalogAdapter,
  TicketRoutingAdapter,
  createTicketActor,
  type ITicketUiRuntime,
} from "@features/tickets";
import { createTicketDependencyAdapters } from "@features/tickets/adapters/TicketDependencyAdapters";
import { TicketAssignmentEligibilityGateway } from "@features/tickets/adapters/TicketAssignmentEligibilityGateway";
import MockTicketStore from "@features/tickets/adapters/mock/MockTicketStore";
import {
  MockTicketCatalogGateway,
  MockTicketAccessGateway,
  MockTicketActivityQuery,
  MockTicketClosureFormGateway,
  MockTicketMasterDataGateway,
  MockTicketNotificationGateway,
  MockTicketSlaReadGateway,
  MockTicketSlaGateway,
  MockIntakeTicketSourceGateway,
  MockTicketWorkflowCapabilities,
  MockTicketRoutingGateway,
} from "@features/tickets/adapters/mock/MockTicketGateways";

const mockTicketDataSource = new MockTicketDataSource();

export interface IUseMockPlatformRuntimeOptions {
  ticketNumberPrefix: string;
}

export const useMockPlatformRuntime = (
  _currentUser: ICurrentUser,
  options: IUseMockPlatformRuntimeOptions,
  adm: MockAdmRuntime,
  mdm: MockMdmRuntime,
  sla: MockSlaRuntime,
) => {
  const ticketCommands = React.useMemo(
    () =>
      new MockTicketCommands(
        mockTicketDataSource,
        sla.slaPolicyCatalog,
        sla.slaCalendarProvider,
        mdm.supportCatalog,
      ),
    [
      mdm.supportCatalog,
      sla.slaCalendarProvider,
      sla.slaPolicyCatalog,
    ],
  );

  const ticketStore = React.useMemo(() => new MockTicketStore(), []);
  const catalogGateway = React.useMemo(
    () => new MockTicketCatalogGateway(mdm.ticketChannelRepository),
    [mdm.ticketChannelRepository],
  );
  const activityQuery = React.useMemo(() => new MockTicketActivityQuery(), []);
  const slaReadGateway = React.useMemo(() => new MockTicketSlaReadGateway(), []);
  const capabilitiesGateway = React.useMemo(() => new MockTicketWorkflowCapabilities(), []);
  const routingGateway = React.useMemo(() => new MockTicketRoutingGateway(), []);

  const canonicalActor = React.useMemo(
    () => createTicketActor(_currentUser.email || "user@ctin.vn", _currentUser.email || "user@ctin.vn", ["Agent"]),
    [_currentUser.email],
  );

  const canonicalTicketCommands = React.useMemo(() => {
    const dependencies = createTicketDependencyAdapters({
      access: new MockTicketAccessGateway(),
      masterData: new MockTicketMasterDataGateway(),
      catalog: catalogGateway,
      routing: routingGateway,
      sla: new MockTicketSlaGateway(),
      closureForm: new MockTicketClosureFormGateway(),
      intake: new MockIntakeTicketSourceGateway(),
      notification: new MockTicketNotificationGateway(),
    });
    return new TicketCommandService(
      ticketStore,
      dependencies.access,
      dependencies.masterData,
      dependencies.sla,
      dependencies.notification,
      dependencies.routing,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      new TicketAssignmentEligibilityGateway(catalogGateway, routingGateway),
      catalogGateway,
    );
  }, [ticketStore, catalogGateway, routingGateway]);

  const queryService = React.useMemo(
    () => new TicketQueryService(ticketStore),
    [ticketStore],
  );

  const ticketUiRuntime: ITicketUiRuntime = React.useMemo(
    () => ({
      commandService: canonicalTicketCommands,
      queryService,
      catalogGateway,
      routingGateway,
      actor: canonicalActor,
      activityQuery,
      slaReadGateway,
      capabilitiesGateway,
      closureFormGateway: undefined,
    }),
    [
      canonicalTicketCommands,
      queryService,
      catalogGateway,
      routingGateway,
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

  const ticketRoutingAdapter = React.useMemo(
    () => new TicketRoutingAdapter(routingGateway),
    [routingGateway],
  );

  const ticketIntakeDataSource = React.useMemo(
    () =>
      new MockTicketIntakeDataSource(
        mockTicketDataSource,
        mdm.supportCatalog,
        { numberPrefix: options.ticketNumberPrefix },
      ),
    [mdm.supportCatalog, options.ticketNumberPrefix],
  );

  const operationsDashboardDataSource = React.useMemo(
    () => new MockOperationsDashboardDataSource(mockTicketDataSource),
    [],
  );

  const operationsRuntime = useMockOperationsRuntime(
    mockTicketDataSource,
    adm.access,
  );

  return {
    operationsDashboardDataSource,
    operationsRuntime,
    ticketCommands,
    canonicalTicketCommands,
    ticketDataSource: mockTicketDataSource,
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
    ticketRoutingAdapter,
  };
};

export type MockPlatformRuntime = ReturnType<typeof useMockPlatformRuntime>;
