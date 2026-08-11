import type { WebPartContext } from "@microsoft/sp-webpart-base";
import * as React from "react";

import { AuditService } from "@core/audit/services/AuditService";
import { SharePointAuditRepository } from "@core/audit/repositories/sharepoint/SharePointAuditRepository";

import {
  getMockBusinessCalendars,
  MockSlaCalendarProvider,
} from "@features/supportMock";
import {
  BusinessCalendarRepository,
  ProjectSlaMappingRepository,
  SharePointSlaAdministrationDataSource,
  SlaPolicyAdministrationRepository,
  SlaVersionHistoryReader,
  SlaWarningPolicyRepository,
  SharePointSlaNotificationRepository,
  SlaTicketIntegrationService,
  SlaTicketResolutionFacade,
  SlaTicketGatewayAdapter,
  TicketSlaEventRepository,
  TicketSlaRepository,
} from "@features/supportSla";
import { SeverityRepository } from "@features/supportCatalog";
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
  const ticketSlaRepository = React.useMemo(
    () => new TicketSlaRepository(context),
    [context],
  );
  const ticketSlaEventRepository = React.useMemo(
    () => new TicketSlaEventRepository(context),
    [context],
  );
  const ticketReader = React.useMemo(
    () => new SharePointSlaTicketReader(context),
    [context],
  );
  const ticketSlaWorkspace = React.useMemo(
    () => new SharePointSlaTicketAdministrationWorkspace(
      ticketReader,
      ticketSlaRepository,
      ticketSlaEventRepository,
      policyRepository,
      mappingRepository,
      calendarRepository,
    ),
    [calendarRepository, mappingRepository, policyRepository, ticketReader, ticketSlaEventRepository, ticketSlaRepository],
  );
  const ticketSlaIntegration = React.useMemo(
    () => new SlaTicketIntegrationService(ticketSlaRepository, ticketSlaEventRepository),
    [ticketSlaEventRepository, ticketSlaRepository],
  );
  const ticketSlaFacade = React.useMemo(() => {
    return new SlaTicketResolutionFacade(
      ticketSlaIntegration,
      {
        getPolicies: () => policyRepository.getAll(),
        getMappings: () => mappingRepository.getAll(),
        getProjectDefaultPolicyId: (projectId) => mappingRepository.getProjectDefaultSlaDefinitionId(projectId),
        calendars: calendarRepository,
      },
    );
  }, [calendarRepository, mappingRepository, policyRepository, ticketSlaIntegration]);
  const ticketSlaGateway = React.useMemo(() => {
    return new SlaTicketGatewayAdapter(
      ticketSlaFacade,
      ticketSlaIntegration,
      ticketSlaWorkspace,
    );
  }, [ticketSlaFacade, ticketSlaIntegration, ticketSlaWorkspace]);
  const slaCalendarProvider = React.useMemo(
    () => new MockSlaCalendarProvider(getMockBusinessCalendars()),
    [],
  );
  const slaAdministrationDataSource = React.useMemo(() => {
    const policyHistory = new SlaVersionHistoryReader(
      new AuditService(new SharePointAuditRepository(context)),
    );
    return new SharePointSlaAdministrationDataSource({
      policies: policyRepository,
      warnings: new SlaWarningPolicyRepository(context),
      calendars: calendarRepository,
      mappings: mappingRepository,
      ticketWorkspace: ticketSlaWorkspace,
      notifications: new SharePointSlaNotificationRepository(context),
      policyHistory,
      severities: new SeverityRepository(context),
    });
  }, [calendarRepository, context, mappingRepository, policyRepository, ticketSlaWorkspace]);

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
