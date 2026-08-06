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
  SlaTicketIntegrationService,
  SlaTicketResolutionFacade,
  SlaTicketGatewayAdapter,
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
  const calendarRepository = React.useMemo(
    () => new BusinessCalendarRepository(context),
    [context],
  );
  const ticketSlaFacade = React.useMemo(() => {
    const snapshots = new TicketSlaRepository(context);
    const events = new TicketSlaEventRepository(context);
    return new SlaTicketResolutionFacade(
      new SlaTicketIntegrationService(snapshots, events),
      {
        getPolicies: () => policyRepository.getAll(),
        getMappings: () => mappingRepository.getAll(),
        calendars: calendarRepository,
      },
    );
  }, [calendarRepository, context, mappingRepository, policyRepository]);
  const ticketSlaGateway = React.useMemo(() => {
    const snapshots = new TicketSlaRepository(context);
    const events = new TicketSlaEventRepository(context);
    return new SlaTicketGatewayAdapter(
      ticketSlaFacade,
      new SlaTicketIntegrationService(snapshots, events),
      snapshots,
      events,
    );
  }, [context, ticketSlaFacade]);
  const slaCalendarProvider = React.useMemo(
    () => new MockSlaCalendarProvider(getMockBusinessCalendars()),
    [],
  );
  const slaAdministrationDataSource = React.useMemo(() => {
    return new SharePointSlaAdministrationDataSource({
      policies: policyRepository,
      warnings: new SlaWarningPolicyRepository(context),
      calendars: calendarRepository,
      mappings: mappingRepository,
      ticketWorkspace: new SharePointSlaTicketAdministrationWorkspace(
        new SharePointSlaTicketReader(context),
        new TicketSlaRepository(context),
        new TicketSlaEventRepository(context),
        policyRepository,
        mappingRepository,
        calendarRepository,
      ),
      notifications: new SharePointSlaNotificationRepository(context),
    });
  }, [calendarRepository, context, mappingRepository, policyRepository]);

  return {
    slaCalendarProvider,
    slaAdministrationDataSource,
    slaPolicies,
    slaPolicyCatalog,
    slaTicketFacade: ticketSlaFacade,
    slaTicketGateway: ticketSlaGateway,
  };
};

export type HybridSlaRuntime = ReturnType<typeof useHybridSlaRuntime>;
