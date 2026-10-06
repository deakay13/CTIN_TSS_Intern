import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ICurrentUser } from "@core/models";
import { PowerAutomateEmailService } from "@core/services";
import SharePointTicketStore from "@features/tickets/adapters/sharepointAdapter/SharePointTicketStore";
import SharePointTicketNumberCounterRepository from "@features/tickets/adapters/sharepointAdapter/SharePointTicketNumberCounterRepository";
import { SharePointTicketSlaGateway } from "@features/tickets/adapters/sharepointAdapter/SharePointTicketSlaGateway";
import {
  TicketCreateAdapter,
  TicketQueueAdapter,
  TicketDetailAdapter,
  TicketCatalogAdapter,
  type ITicketUiRuntime,
  type ITicketSlaConfigurationGateway,
  type ITicketProjectSlaCoverage,
} from "@features/tickets/adapters/TicketUiAdapters";
import { TicketRoutingAdapter } from "@features/tickets/adapters/TicketRoutingAdapter";
import { SharePointTicketAssignmentEligibilityGateway } from "@features/tickets/adapters/sharepointAdapter/SharePointTicketAssignmentEligibilityGateway";
import {
  SharePointTicketAccessGateway,
  SharePointTicketMasterDataGateway,
  SharePointTicketNotificationGateway,
  SharePointTicketAttachmentGateway,
  SharePointTicketActivityAttachmentGateway,
} from "@features/tickets/adapters/sharepointAdapter/SharePointTicketDependencyAdapters";
import {
  SharePointSupportTeamRepository,
  SharePointTeamScopeRepository,
  SharePointTeamScopeReferenceRepository,
  SharePointTssEmployeeRepository,
  SharePointEmployeeCapabilityRepository,
} from "@features/supportOrganization/repositories";
import { RoutingService } from "@features/supportOrganization/services/RoutingService";
import { TeamScopeReferenceService } from "@features/supportOrganization/services/TeamScopeReferenceService";
import { TeamRoutingCapabilityGateway } from "@features/supportOrganization/services/TeamRoutingCapabilityGateway";
import { SharePointTicketActivityQuery } from "@features/tickets/adapters/sharepointAdapter/SharePointTicketActivityQuery";
import { SharePointTicketCatalogGateway } from "@features/tickets/adapters/sharepointAdapter/SharePointTicketCatalogGateway";
import { SharePointTicketWorkflowCapabilities } from "@features/tickets/adapters/sharepointAdapter/SharePointTicketWorkflowCapabilities";
import { SharePointAuthorizedTicketQueryGateway } from "@features/tickets/adapters/sharepointAdapter/SharePointAuthorizedTicketQueryGateway";
import { SharePointTicketSlaReadGateway } from "@features/tickets/adapters/sharepointAdapter/SharePointTicketSlaReadGateway";
import { TicketCommandService } from "@features/tickets/services/TicketCommandService";
import TicketNumberService from "@features/tickets/services/TicketNumberService";
import { TicketQueryService } from "@features/tickets/services/TicketQueryService";
import type { ITicketActor, ITicketReadModel, ITicketSlaSnapshot } from "@features/tickets/contracts/ITicketContracts";
import type { ITicketRuntimeAccess } from "@features/tickets/contracts/TicketAuthorization";
import type { ITicketClosureFormGateway, ITicketSlaGateway } from "@features/tickets/contracts/ITicketDependencyGateways";
import { FrmTicketClosureFormGateway } from "@features/dynamicForms/adapters/FrmTicketClosureFormGateway";
import { FrmTicketEmailTemplateRenderer } from "@features/dynamicForms/adapters/FrmTicketEmailTemplateRenderer";
import {
  MockOperationsDashboardDataSource,
  MockTicketDataSource,
} from "@features/supportMock";
import { useMockOperationsRuntime } from "@features/supportMock/viewmodels/useMockOperationsRuntime";

import { useSharePointAdmRuntime } from "./modules/useSharePointAdmRuntime";
import { useFrmRuntime } from "./modules/useFrmRuntime";
import { useHybridSlaRuntime } from "./modules/useHybridSlaRuntime";
import { useSharePointMdmRuntime } from "./modules/useSharePointMdmRuntime";
import { AdmTicketRoutingGateway } from "./modules/AdmTicketRoutingGateway";
import { PlainTextPowerAutomateEmailSender } from "./modules/PlainTextPowerAutomateEmailSender";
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

  const ticketNumberCounterRepository = React.useMemo(
    () => new SharePointTicketNumberCounterRepository(
      context,
      (counterKey) => sharePointTicketStore.findLatestSequence(counterKey),
    ),
    [context, sharePointTicketStore],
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
  const activityAttachmentGateway = React.useMemo(
    () => new SharePointTicketActivityAttachmentGateway(context),
    [context],
  );
  const ticketRoutingGateway = React.useMemo(
    () => {
      const teamRepository = new SharePointSupportTeamRepository(context);
      const employeeRepository = new SharePointTssEmployeeRepository(context);
      const scopeRepository = new SharePointTeamScopeRepository(context);
      const capabilityRepository = new SharePointEmployeeCapabilityRepository(context);
      const referenceService = new TeamScopeReferenceService(new SharePointTeamScopeReferenceRepository(context));
      const capabilityGateway = new TeamRoutingCapabilityGateway(
        teamRepository,
        employeeRepository,
        capabilityRepository,
      );
      return new AdmTicketRoutingGateway(new RoutingService(
        scopeRepository,
        teamRepository,
        referenceService,
        capabilityGateway,
      ));
    },
    [context],
  );

  const ticketAccessGateway = React.useMemo(
    () => new SharePointTicketAccessGateway(context),
    [context],
  );
  const authorizedTicketQueries = React.useMemo(
    () => new SharePointAuthorizedTicketQueryGateway(context, ticketAccessGateway),
    [context, ticketAccessGateway],
  );
  const [ticketRuntimeAccess, setTicketRuntimeAccess] = React.useState<ITicketRuntimeAccess>();
  const [ticketAccessLoading, setTicketAccessLoading] = React.useState(true);
  const [ticketAccessError, setTicketAccessError] = React.useState<string | undefined>();

  React.useEffect(() => {
    let disposed = false;
    setTicketAccessLoading(true);
    setTicketAccessError(undefined);
    setTicketRuntimeAccess(undefined);
    void ticketAccessGateway.getRuntimeAccess(currentUser.email || "")
      .then((access) => {
        if (!disposed) setTicketRuntimeAccess(access);
      })
      .catch((error) => {
        if (!disposed) {
          setTicketAccessError(error instanceof Error ? error.message : String(error));
        }
      })
      .finally(() => {
        if (!disposed) setTicketAccessLoading(false);
      });
    return () => { disposed = true; };
  }, [currentUser.email, ticketAccessGateway]);

  const ticketSlaGateway = React.useMemo<ITicketSlaGateway & {
    validateConfiguration?(ticket: ITicketReadModel): Promise<ITicketSlaSnapshot>;
    get(ticketId: number): Promise<ITicketSlaSnapshot | undefined>;
    resolveOutOfScope(input: { slaCode: string; occurredAt?: Date }): Promise<{ severityId: number; severityLevel?: string; snapshot: ITicketSlaSnapshot }>;
    startOutOfScope(ticket: ITicketReadModel, slaCode?: string): Promise<ITicketSlaSnapshot | void>;
    startCorrected(ticket: ITicketReadModel, projectId: number, severityId: number, occurredAt?: Date): Promise<ITicketSlaSnapshot | void>;
  }>(() => {
    const gateway = sla.slaTicketGateway;
    if (!gateway) {
      throw new Error("SLA ticket gateway is not configured for the SharePoint runtime.");
    }

    const outOfScopeGateway = new SharePointTicketSlaGateway(context);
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
      resolveOutOfScope: (input) => outOfScopeGateway.resolveOutOfScope(input),
      startOutOfScope: (ticket, slaCode) => outOfScopeGateway.startOutOfScope(ticket, slaCode),
      startCorrected: (ticket, projectId, severityId, occurredAt) => outOfScopeGateway.startCorrected(ticket, projectId, severityId, occurredAt),
      get: (ticketId) => gateway.get(ticketId) as Promise<ITicketSlaSnapshot | undefined>,
      approvePause: (ticketId, occurredAt, note) => gateway.approvePause(ticketId, occurredAt, note),
      rejectPause: (ticketId, occurredAt, note) => gateway.rejectPause(ticketId, occurredAt, note),
      signalMilestone: (ticketId, milestone, occurredAt, operationKey, correlationId) =>
        gateway.signalMilestone(ticketId, milestone, occurredAt, operationKey, correlationId),
      pause: (ticketId, reason, occurredAt, operationKey, correlationId, note) =>
        gateway.pause(ticketId, reason, occurredAt, operationKey, correlationId, note),
      resume: (ticketId, occurredAt, operationKey, correlationId) =>
        gateway.resume(ticketId, occurredAt, operationKey, correlationId),
    };
  }, [context, sla.slaTicketGateway]);

  const ticketSlaConfigurationGateway = React.useMemo<ITicketSlaConfigurationGateway | undefined>(() => {
    const gateway = sla.slaTicketGateway;
    if (!gateway) return undefined;

    return {
      preview: async ({ projectId, severityId, occurredAt }) => {
        const validated = await gateway.validateConfiguration({
          id: 0,
          ticketCode: "PREVIEW",
          projectId,
          severityId,
          createdAt: occurredAt || new Date(),
        });
        return {
          policyCode: validated.policyCode,
          policyRevisionLabel: validated.policyRevisionLabel,
          state: validated.state,
          policyVersion: validated.policyVersion,
          responseDueAt: validated.responseDueAt,
          onsiteDueAt: validated.onsiteDueAt,
          workaroundDueAt: validated.workaroundDueAt,
          resolutionDueAt: validated.resolutionDueAt,
        };
      },
      resolveOutOfScope: async ({ occurredAt } = {}) => {
        const resolved = await ticketSlaGateway.resolveOutOfScope({ slaCode: "Out of scope", occurredAt });
        return {
          severityId: resolved.severityId,
          severityLevel: resolved.severityLevel,
          ...resolved.snapshot,
        };
      },
      getProjectCoverage: async ({ projectId, occurredAt }) => {
        const coverageAt = occurredAt || new Date();
        const severities = await catalogGateway.getSeverities();
        const serviceResolution = gateway.getProjectServiceResolution
          ? await gateway.getProjectServiceResolution({ projectId, occurredAt: coverageAt })
          : undefined;
        if (serviceResolution?.status === "Expired") {
          const outOfScopeSeverity = serviceResolution.severityId
            ? severities.find((severity) => severity.id === serviceResolution.severityId)
            : undefined;
          if (!outOfScopeSeverity) {
            return {
              projectId,
              severities: [],
              issues: [{
                severityId: serviceResolution.severityId,
                code: serviceResolution.severityId ? "SeverityMismatch" : "NoMapping",
                message: serviceResolution.message ||
                  `Project #${projectId} has expired and no valid Out of scope SLA severity is available.`,
              }],
            };
          }
          return {
            projectId,
            preferredSeverityId: outOfScopeSeverity.id,
            severities: [{
              id: outOfScopeSeverity.id,
              code: outOfScopeSeverity.code,
              level: outOfScopeSeverity.level,
            }],
            issues: [],
          };
        }
        const validSeverities: {
          id: number;
          code: string;
          level: string;
          projectSlaMappingPriority?: number;
        }[] = [];
        const issues: ITicketProjectSlaCoverage["issues"][number][] = [];
        await Promise.all(severities.map(async (sev) => {
          try {
            const validation = await gateway.validateConfiguration({
              id: 0,
              ticketCode: "VALIDATE",
              projectId,
              severityId: sev.id,
              createdAt: coverageAt,
            });
            if (validation.state === "NotConfigured") {
              issues.push({
                severityId: sev.id,
                code: "NoMapping",
                message: `No Published SLA Definition maps Project #${projectId} and Severity #${sev.id}.`,
              });
            } else {
              validSeverities.push({
                id: sev.id,
                code: sev.code,
                level: sev.level,
                ...(validation.projectSlaMappingPriority !== undefined
                  ? { projectSlaMappingPriority: validation.projectSlaMappingPriority }
                  : {}),
              });
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            const code = /Multiple Published SLA Definitions|Multiple SLA mappings|Multiple effective SLA mappings/i.test(msg)
              ? "PriorityConflict"
              : /not Published|NotPublished/i.test(msg)
                ? "NotPublished"
                : /Severity mismatch|SeverityId does not match/i.test(msg)
                  ? "SeverityMismatch"
                  : /not effective|NotEffective/i.test(msg)
                    ? "NotEffective"
                    : "NoMapping";
            issues.push({ severityId: sev.id, code, message: msg });
          }
        }));
        const rankedSeverities = validSeverities
          .filter((severity) => severity.projectSlaMappingPriority !== undefined)
          .sort((left, right) =>
            (left.projectSlaMappingPriority as number) - (right.projectSlaMappingPriority as number) ||
            left.id - right.id);
        const preferredSeverityId = rankedSeverities[0]?.id;
        return {
          projectId,
          ...(preferredSeverityId !== undefined ? { preferredSeverityId } : {}),
          severities: validSeverities
            .map((severity) => ({ id: severity.id, code: severity.code, level: severity.level }))
            .sort((a, b) => a.id - b.id),
          issues,
        };
      },
    };
  }, [catalogGateway, sla.slaTicketGateway, ticketSlaGateway]);

  const closureFormGateway = React.useMemo<ITicketClosureFormGateway | undefined>(() => {
    if (frm.status !== "ready" || !frm.services) return undefined;
    return new FrmTicketClosureFormGateway(
      frm.services.runtimeService,
      frm.services.responseService,
    );
  }, [frm.services, frm.status]);

  const canonicalTicketCommands = React.useMemo(() => {
    const masterData = new SharePointTicketMasterDataGateway(context);
    const notification = new SharePointTicketNotificationGateway(
      context,
      frm.status === "ready" && frm.services
        ? new FrmTicketEmailTemplateRenderer(frm.services.runtimeEmailService)
        : undefined,
      new PlainTextPowerAutomateEmailSender(
        new PowerAutomateEmailService(context),
      ),
      async (ticket) => sla.resolvePrimaryTeamLeadEmails?.(ticket.assignedTeamId || 0) || [],
    );
    return new TicketCommandService(
      sharePointTicketStore,
      ticketAccessGateway,
      masterData,
      ticketSlaGateway,
      notification,
      ticketRoutingGateway,
      undefined,
      closureFormGateway,
      undefined,
      new TicketNumberService(sharePointTicketStore, ticketNumberCounterRepository),
      activityAttachmentGateway,
      new SharePointTicketAssignmentEligibilityGateway(context, ticketRoutingGateway),
      catalogGateway,
    );
  }, [sharePointTicketStore, ticketNumberCounterRepository, context, ticketAccessGateway, ticketRoutingGateway, ticketSlaGateway, closureFormGateway, activityAttachmentGateway, catalogGateway, frm.services, frm.status]);

  const queryService = React.useMemo(
    () => new TicketQueryService(sharePointTicketStore, ticketAccessGateway, authorizedTicketQueries),
    [sharePointTicketStore, ticketAccessGateway, authorizedTicketQueries],
  );

  const activityQuery = React.useMemo(
    () => new SharePointTicketActivityQuery(context),
    [context],
  );
  const slaReadGateway = React.useMemo(() => {
    const base = new SharePointTicketSlaReadGateway(context);
    return {
      get: async (ticketId: number) => {
        const [legacy, canonical] = await Promise.all([base.get(ticketId), ticketSlaGateway.get(ticketId)]);
        return canonical ? { ...legacy, ...canonical } : legacy;
      },
      getMany: async (ticketIds: readonly number[]) => {
        const batch = await base.getMany(ticketIds);
        const snapshots = new Map(batch.snapshots);
        const canonical = await Promise.all(ticketIds.map(async (ticketId) => {
          try {
            return [ticketId, await ticketSlaGateway.get(ticketId)] as const;
          } catch {
            return [ticketId, undefined] as const;
          }
        }));
        canonical.forEach(([ticketId, snapshot]) => {
          if (snapshot) snapshots.set(ticketId, { ...snapshots.get(ticketId), ...snapshot });
        });
        return { ...batch, snapshots };
      },
    };
  }, [context, ticketSlaGateway]);
  const capabilitiesGateway = React.useMemo(
    () => {
      const base = new SharePointTicketWorkflowCapabilities(ticketAccessGateway);
      return {
        get: async (actor: ITicketActor, ticket: ITicketReadModel) => {
          const capabilities = await base.get(actor, ticket);
          const slaSnapshot = ticket.status === "InProgress" ? await ticketSlaGateway.get(ticket.id) : undefined;
          const pendingPause = slaSnapshot?.pauseRequest?.status === "PendingApproval";
          const frmReady = frm.status === "ready" && !!closureFormGateway;
          return {
            ...capabilities,
            canResolve: Boolean(capabilities.canResolve) && frmReady,
            canClose: Boolean(capabilities.canClose) && frmReady,
            canApprove: Boolean(capabilities.canApprove) && frmReady,
            canEscalate: Boolean(capabilities.canEscalate) && frmReady,
            canApprovePause: pendingPause && Boolean(slaSnapshot?.canApprovePause),
            canRejectPause: pendingPause && Boolean(slaSnapshot?.canRejectPause),
          };
        },
        getMany: async (actor: ITicketActor, tickets: readonly ITicketReadModel[]) => {
          const capabilities = await base.getMany(actor, tickets);
          const frmReady = frm.status === "ready" && !!closureFormGateway;
          return capabilities.map((item, index) => {
            const ticket = tickets[index];
            const pendingPause = ticket?.status === "InProgress" &&
              ticket.slaSnapshot?.pauseRequest?.status === "PendingApproval";
            return {
              ...item,
              canResolve: Boolean(item.canResolve) && frmReady,
              canClose: Boolean(item.canClose) && frmReady,
              canApprove: Boolean(item.canApprove) && frmReady,
              canEscalate: Boolean(item.canEscalate) && frmReady,
              canApprovePause: pendingPause && Boolean(ticket.slaSnapshot?.canApprovePause),
              canRejectPause: pendingPause && Boolean(ticket.slaSnapshot?.canRejectPause),
            };
          });
        },
      };
    },
    [closureFormGateway, frm.status, ticketAccessGateway, ticketSlaGateway],
  );

  const canonicalActor = React.useMemo(() => {
    const email = currentUser.email || "";
    const actor: ITicketActor = { userId: email, email, roles: [] };
    return actor;
  }, [currentUser.email]);

  const ticketUiRuntime: ITicketUiRuntime = React.useMemo(
    () => ({
      commandService: canonicalTicketCommands,
      queryService,
      catalogGateway,
      routingGateway: ticketRoutingGateway,
      actor: canonicalActor,
      access: ticketRuntimeAccess,
      accessGateway: ticketAccessGateway,
      activityQuery,
      activityAttachmentGateway,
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
      ticketRoutingGateway,
      canonicalActor,
      ticketRuntimeAccess,
      ticketAccessGateway,
      activityQuery,
      activityAttachmentGateway,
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

  const ticketRoutingAdapter = React.useMemo(
    () => new TicketRoutingAdapter(ticketRoutingGateway),
    [ticketRoutingGateway],
  );

  const operationsDashboardDataSource = React.useMemo(
    () => new MockOperationsDashboardDataSource(nonTktMockTicketDataSource),
    [nonTktMockTicketDataSource],
  );

  const operationsRuntime = useMockOperationsRuntime(
    nonTktMockTicketDataSource,
    adm.access,
  );

  const platform = {
    ticketAccessLoading,
    ticketAccessError,
    operationsDashboardDataSource,
    operationsRuntime,
    canonicalTicketCommands,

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

  return { adm, frm, mdm, platform, sla };
};
