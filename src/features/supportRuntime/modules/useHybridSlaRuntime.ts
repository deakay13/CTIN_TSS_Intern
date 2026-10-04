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
  CalendarExceptionRepository,
  ProjectSlaMappingRepository,
  SharePointSlaAdministrationDataSource,
  SlaPolicyAdministrationRepository,
  SlaVersionHistoryReader,
  SlaWarningPolicyRepository,
  SharePointSlaNotificationRepository,
  SlaTicketIntegrationService,
  SlaTicketResolutionFacade,
  SlaTicketGatewayAdapter,
  SlaRuntimeAccessResolver,
  resolveSlaActorAccess,
  TicketSlaEventRepository,
  TicketSlaRepository,
} from "@features/supportSla";
import { SeverityRepository } from "@features/supportCatalog";
import { SharePointPermissionAssignmentRepository } from "@features/supportAccess";
import { SharePointSupportTeamRepository } from "../../supportOrganization/repositories/SharePointSupportTeamRepository";
import { SharePointTssEmployeeRepository } from "../../supportOrganization/repositories/SharePointTssEmployeeRepository";
import { useMockSlaPolicySnapshot } from "../useMockSlaPolicySnapshot";
import type { ISlaRuntime } from "./useMockSlaRuntime";
import SharePointSlaTicketAdministrationWorkspace from "./SharePointSlaTicketAdministrationWorkspace";
import SharePointSlaPolicyCatalog from "./SharePointSlaPolicyCatalog";
import SharePointSlaTicketReader from "./SharePointSlaTicketReader";
import SharePointSlaRecipientResolver from "./SharePointSlaRecipientResolver";

/**
 * SLA configuration and Ticket SLA instances are persisted in SharePoint.
 * The runtime adapter joins Ticket-owned fields without introducing a direct
 * dependency from the SLA feature to the Ticket feature.
 */
export const useHybridSlaRuntime = (
  context: WebPartContext,
): ISlaRuntime => {
  const slaAccessResolver = React.useMemo(() => new SlaRuntimeAccessResolver(context), [context]);
  const slaCommandActorResolver = React.useCallback(async (displayName: string) => {
    const email = context.pageContext.user.email || context.pageContext.user.loginName || "";
    if (!email.trim()) throw new Error("SLA command actor email is unavailable.");
    const access = await slaAccessResolver.resolve(email);
    const resolved = resolveSlaActorAccess(access);
    return {
      actor: {
        ...resolved.actor,
        displayName: resolved.actor.displayName || displayName,
      },
      isResourceAllowed: (actionCode: string, resource: Parameters<NonNullable<typeof access.isResourceAllowed>>[1]): boolean =>
        access.isResourceAllowed
          ? access.isResourceAllowed(actionCode, resource)
          : access.can(actionCode),
    };
  }, [context, slaAccessResolver]);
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
  const calendarExceptionRepository = React.useMemo(
    () => new CalendarExceptionRepository(context),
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
  const recipientResolver = React.useMemo(() => new SharePointSlaRecipientResolver(
    new SharePointPermissionAssignmentRepository(context),
    new SharePointSupportTeamRepository(context),
    new SharePointTssEmployeeRepository(context),
  ), [context]);
  const ticketSlaWorkspace = React.useMemo(
    () => new SharePointSlaTicketAdministrationWorkspace(
      ticketReader,
      ticketSlaRepository,
      ticketSlaEventRepository,
      policyRepository,
      mappingRepository,
      calendarRepository,
      recipientResolver,
    ),
    [calendarRepository, mappingRepository, policyRepository, recipientResolver, ticketReader, ticketSlaEventRepository, ticketSlaRepository],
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
        getProjectDefaultSlaDefinitionId: (projectId) => mappingRepository.getProjectDefaultSlaDefinitionId(projectId),
        getProjectServicePeriod: (projectId) => mappingRepository.getProjectServicePeriod(projectId),
        calendars: calendarRepository,
      },
    );
  }, [calendarRepository, mappingRepository, policyRepository, ticketSlaIntegration]);
  const ticketSlaGateway = React.useMemo(() => {
    return new SlaTicketGatewayAdapter(
      ticketSlaFacade,
      ticketSlaIntegration,
      ticketSlaWorkspace,
      slaCommandActorResolver,
    );
  }, [slaCommandActorResolver, ticketSlaFacade, ticketSlaIntegration, ticketSlaWorkspace]);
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
      calendarExceptions: calendarExceptionRepository,
      mappings: mappingRepository,
      ticketWorkspace: ticketSlaWorkspace,
      notifications: new SharePointSlaNotificationRepository(context),
      policyHistory,
      severities: new SeverityRepository(context),
    });
  }, [calendarExceptionRepository, calendarRepository, context, mappingRepository, policyRepository, ticketSlaWorkspace]);

  return {
    slaCalendarProvider,
    slaAdministrationDataSource,
    slaPolicies,
    slaPolicyCatalog,
    slaTicketFacade: ticketSlaFacade,
    slaTicketGateway: ticketSlaGateway,
    resolvePrimaryTeamLeadEmails: (teamId: number) => recipientResolver.resolvePrimaryTeamLead(String(teamId)),
  };
};

export type HybridSlaRuntime = ReturnType<typeof useHybridSlaRuntime>;
