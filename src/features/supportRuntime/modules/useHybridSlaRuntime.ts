import type { WebPartContext } from "@microsoft/sp-webpart-base";
import * as React from "react";

import {
  createMockSlaPolicyCatalog,
  getMockBusinessCalendars,
  MockSlaAdministrationDataSource,
  MockSlaCalendarProvider,
  MockSlaTicketAdministrationWorkspace,
} from "@features/supportMock";
import {
  BusinessCalendarRepository,
  ProjectSlaMappingRepository,
  SharePointSlaAdministrationDataSource,
  SlaPolicyAdministrationRepository,
  SlaWarningPolicyRepository,
  SharePointSlaNotificationRepository,
} from "@features/supportSla";
import { useMockSlaPolicySnapshot } from "../useMockSlaPolicySnapshot";
import type { ISlaRuntime } from "./useMockSlaRuntime";

/**
 * Pre-merge SLA runtime.
 *
 * SLA-owned configuration is persisted in SharePoint. Ticket/ADM/MDM-facing
 * state remains behind a mock workspace until those feature gateways merge.
 */
export const useHybridSlaRuntime = (
  context: WebPartContext,
): ISlaRuntime => {
  const slaPolicyCatalog = React.useMemo(createMockSlaPolicyCatalog, []);
  const mockDataSource = React.useMemo(
    () => new MockSlaAdministrationDataSource(slaPolicyCatalog),
    [slaPolicyCatalog],
  );
  const slaPolicies = useMockSlaPolicySnapshot(slaPolicyCatalog);
  const slaCalendarProvider = React.useMemo(
    () => new MockSlaCalendarProvider(getMockBusinessCalendars()),
    [],
  );
  const slaAdministrationDataSource = React.useMemo(() => {
    const policies = new SlaPolicyAdministrationRepository(context);
    const mappings = new ProjectSlaMappingRepository(context);
    return new SharePointSlaAdministrationDataSource({
      policies,
      warnings: new SlaWarningPolicyRepository(context),
      calendars: new BusinessCalendarRepository(context),
      mappings,
      ticketWorkspace: new MockSlaTicketAdministrationWorkspace(
        mockDataSource,
        policies,
        mappings,
      ),
      notifications: new SharePointSlaNotificationRepository(context),
    });
  }, [context, mockDataSource]);

  return {
    slaCalendarProvider,
    slaAdministrationDataSource,
    slaPolicies,
    slaPolicyCatalog,
  };
};

export type HybridSlaRuntime = ReturnType<typeof useHybridSlaRuntime>;
