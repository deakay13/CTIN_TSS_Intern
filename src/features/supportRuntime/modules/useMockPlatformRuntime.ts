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
  MockTicketStore,
  TicketCommandService,
  createTicketDependencyAdapters,
} from "@features/tickets";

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
  const canonicalTicketCommands = React.useMemo(() => {
    const dependencies = createTicketDependencyAdapters();
    return new TicketCommandService(
      new MockTicketStore(),
      dependencies.access,
      dependencies.masterData,
      dependencies.sla,
      dependencies.notification,
    );
  }, []);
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
  };
};

export type MockPlatformRuntime = ReturnType<typeof useMockPlatformRuntime>;
