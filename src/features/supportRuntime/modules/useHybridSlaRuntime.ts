import type { WebPartContext } from "@microsoft/sp-webpart-base";
import * as React from "react";

import {
  getMockBusinessCalendars,
  MockSlaCalendarProvider,
} from "@features/supportMock";
import {
  BusinessCalendarRepository,
  ProjectSlaMappingRepository,
  SharePointSlaAdministrationDataSource,
  SlaPolicyAdministrationRepository,
  SlaWarningPolicyRepository,
  SharePointSlaNotificationRepository,
  TicketSlaEventRepository,
  TicketSlaRepository,
} from "@features/supportSla";
import { useMockSlaPolicySnapshot } from "../useMockSlaPolicySnapshot";
import type { ISlaRuntime } from "./useMockSlaRuntime";
import SharePointSlaTicketAdministrationWorkspace from "./SharePointSlaTicketAdministrationWorkspace";
import SharePointSlaPolicyCatalog from "./SharePointSlaPolicyCatalog";
import SharePointSlaTicketReader from "./SharePointSlaTicketReader";

/**
 * SLA configuration and Ticket SLA instances are persisted in SharePoint.
 * The runtime adapter joins Ticket-owned fields without introducing a direct
 * dependency from the SLA feature to the Ticket feature.
 */
export const useHybridSlaRuntime = (
  context: WebPartContext,
): ISlaRuntime => {
  const policyRepository = React.useMemo(
    () => new SlaPolicyAdministrationRepository(context),
    [context],
  );
  const mappingRepository = React.useMemo(
    () => new ProjectSlaMappingRepository(context),
    [context],
  );
  const slaPolicyCatalog = React.useMemo(
    () => new SharePointSlaPolicyCatalog(policyRepository, mappingRepository),
    [mappingRepository, policyRepository],
  );
  const slaPolicies = useMockSlaPolicySnapshot(slaPolicyCatalog);
  const slaCalendarProvider = React.useMemo(
    () => new MockSlaCalendarProvider(getMockBusinessCalendars()),
    [],
  );
  const slaAdministrationDataSource = React.useMemo(() => {
    return new SharePointSlaAdministrationDataSource({
      policies: policyRepository,
      warnings: new SlaWarningPolicyRepository(context),
      calendars: new BusinessCalendarRepository(context),
      mappings: mappingRepository,
      ticketWorkspace: new SharePointSlaTicketAdministrationWorkspace(
        new SharePointSlaTicketReader(context),
        new TicketSlaRepository(context),
        new TicketSlaEventRepository(context),
        policyRepository,
        mappingRepository,
        new BusinessCalendarRepository(context),
      ),
      notifications: new SharePointSlaNotificationRepository(context),
    });
  }, [context, mappingRepository, policyRepository]);

  return {
    slaCalendarProvider,
    slaAdministrationDataSource,
    slaPolicies,
    slaPolicyCatalog,
  };
};

export type HybridSlaRuntime = ReturnType<typeof useHybridSlaRuntime>;
