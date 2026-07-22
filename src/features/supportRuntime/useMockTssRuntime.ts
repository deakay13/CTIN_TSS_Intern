import * as React from "react";

import type { ICurrentUser } from "@core/models";
import {
  createMockSlaPolicyCatalog,
  createMockSupportAccess,
  createMockSupportCatalog,
  getMockAssets,
  getMockBusinessCalendars,
  getMockSlaPolicies,
  getMockSupportImportSchemas,
  getMockSupportImportSources,
  getMockSupportProjects,
  MockOperationsDashboardDataSource,
  MockSlaCalendarProvider,
  MockStaffSkillDataSource,
  MockSupportImportDataSource,
  MockTicketCommands,
  MockTicketDataSource,
  MockTicketIntakeDataSource,
} from "@features/supportMock";
import { useMockOperationsRuntime } from "@features/supportMock/viewmodels/useMockOperationsRuntime";

const mockTicketDataSource = new MockTicketDataSource();

export interface IMockTssRuntimeOptions {
  ticketNumberPrefix: string;
}

/**
 * Composes every mock-only dependency in one place. Page composition stays
 * independent from the backing data source and can be reused by future runtimes.
 */
export const useMockTssRuntime = (
  currentUser: ICurrentUser,
  options: IMockTssRuntimeOptions,
) => {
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
  const ticketIntakeDataSource = React.useMemo(
    () => new MockTicketIntakeDataSource(
      mockTicketDataSource,
      { numberPrefix: options.ticketNumberPrefix, supportProjects },
    ),
    [options.ticketNumberPrefix, supportProjects],
  );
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

  return {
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
    supportImportDataSource,
    supportProjects,
    ticketCommands,
    ticketDataSource: mockTicketDataSource,
    ticketIntakeDataSource,
  };
};
