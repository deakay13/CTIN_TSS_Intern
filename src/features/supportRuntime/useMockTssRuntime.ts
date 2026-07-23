import * as React from "react";

import type { ICurrentUser } from "@core/models";
import {
  createMockSlaPolicyCatalog,
  createMockSupportAccess,
  createMockSupportCatalog,
  getMockBusinessCalendars,
  getMockSupportImportSchemas,
  getMockSupportImportSources,
  MockOperationsDashboardDataSource,
  MockSlaCalendarProvider,
  MockStaffSkillDataSource,
  MockSupportOrganizationDataSource,
  MockSupportImportDataSource,
  MockTicketCommands,
  MockTicketDataSource,
  MockTicketIntakeDataSource,
} from "@features/supportMock";
import { useMockOperationsRuntime } from "@features/supportMock/viewmodels/useMockOperationsRuntime";
import { useMockCatalogSnapshot } from "./useMockCatalogSnapshot";
import { useMockSlaPolicySnapshot } from "./useMockSlaPolicySnapshot";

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
  const supportCatalog = React.useMemo(createMockSupportCatalog, []);
  const catalogSnapshot = useMockCatalogSnapshot(supportCatalog);
  const { projects: supportProjects, assets, categories: supportCategories } = catalogSnapshot;
  const slaPolicyCatalog = React.useMemo(createMockSlaPolicyCatalog, []);
  const slaPolicies = useMockSlaPolicySnapshot(slaPolicyCatalog);
  const slaCalendarProvider = React.useMemo(
    () => new MockSlaCalendarProvider(getMockBusinessCalendars()),
    [],
  );
  const ticketCommands = React.useMemo(
    () => new MockTicketCommands(mockTicketDataSource, slaPolicyCatalog, slaCalendarProvider, supportCatalog),
    [slaCalendarProvider, slaPolicyCatalog, supportCatalog],
  );
  const ticketIntakeDataSource = React.useMemo(
    () => new MockTicketIntakeDataSource(
      mockTicketDataSource,
      supportCatalog,
      { numberPrefix: options.ticketNumberPrefix },
    ),
    [options.ticketNumberPrefix, supportCatalog],
  );
  const operationsDashboardDataSource = React.useMemo(
    () => new MockOperationsDashboardDataSource(mockTicketDataSource),
    [],
  );
  const supportImportDataSource = React.useMemo(() => new MockSupportImportDataSource(), []);
  const staffSkillDataSource = React.useMemo(() => new MockStaffSkillDataSource(), []);
  const supportOrganizationRepository = React.useMemo(() => new MockSupportOrganizationDataSource(), []);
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
    supportCategories,
    supportImportDataSource,
    supportOrganizationRepository,
    supportProjects,
    ticketCommands,
    ticketDataSource: mockTicketDataSource,
    ticketIntakeDataSource,
  };
};
