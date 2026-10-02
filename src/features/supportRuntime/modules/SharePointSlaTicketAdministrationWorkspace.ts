import {
  SlaTicketIntegrationService,
  type ISlaPolicyAdministrationRepository,
  type ISlaProjectMappingAdministrationRepository,
  type ISlaRecalculationCatalog,
  type ISlaRecipientContext,
  type ISlaRecipientIdentity,
  type SlaWarningRecipientTarget,
  type ISlaTicketAdministrationWorkspace,
  type ITicketSlaAggregate,
  type ITicketSlaEventRepository,
  type ITicketSlaEvent,
  type ITicketSlaRepository,
  type ITicketSlaSnapshot,
  type ITicketSla,
  type ISlaPauseRecord,
  TICKET_SLA_TARGETS,
  TICKET_SLA_LIFECYCLE_STATES,
  type TicketSlaLifecycleState,
  type ISlaPolicyAdministrationRecord,
  type IBusinessCalendar,
  type IBusinessCalendarRepository,
  type ISlaProjectOption,
} from "@features/supportSla";
import type {
  ISlaTicketReader,
  ISlaTicketRecord,
} from "./SharePointSlaTicketReader";
import type SharePointSlaRecipientResolver from "./SharePointSlaRecipientResolver";
import TicketSlaLifecycleService from "@features/supportSla/services/TicketSlaLifecycleService";
import createSlaProjectionCalendar from "@features/supportSla/services/SlaProjectionCalendarFactory";

const EMPTY_TICKET_SLA: ITicketSlaAggregate = {
  snapshot: {
    ticketId: 0,
    ticketCode: "",
    projectId: 0,
    severity: "Medium",
    state: "NotConfigured",
    actuals: {},
    pauseHistory: [],
    createdAt: new Date(0),
    updatedAt: new Date(0),
  },
  events: [],
};

/**
 * Runtime integration joining Ticket-owned data with SLA-owned persistence.
 * Reads never create a Ticket SLA; only explicit commands persist changes.
 */
export default class SharePointSlaTicketAdministrationWorkspace
implements ISlaTicketAdministrationWorkspace {
  private readonly integration: SlaTicketIntegrationService;
  private readonly recoveryLifecycle = new TicketSlaLifecycleService();

  public constructor(
    private readonly tickets: ISlaTicketReader,
    private readonly ticketSlas: ITicketSlaRepository & {
      getAll(): Promise<readonly ITicketSlaSnapshot[]>;
    },
    private readonly ticketSlaEvents: ITicketSlaEventRepository,
    private readonly policies: ISlaPolicyAdministrationRepository,
    private readonly mappings: ISlaProjectMappingAdministrationRepository,
    private readonly calendars?: IBusinessCalendarRepository,
    private readonly recipientResolver?: SharePointSlaRecipientResolver,
  ) {
    this.integration = new SlaTicketIntegrationService(ticketSlas, ticketSlaEvents);
  }

  public async load(): Promise<ITicketSlaAggregate> {
    const items = await this.loadAll();
    return items[0] || EMPTY_TICKET_SLA;
  }

  public async loadByTicketId(ticketId: number): Promise<ITicketSlaAggregate | undefined> {
    const [ticket, stored, policies, projectOptions] = await Promise.all([
      this.tickets.getById(ticketId),
      this.ticketSlas.getByTicketId(ticketId),
      this.policies.getAll(),
      this.mappings.getProjectOptions ? this.mappings.getProjectOptions() : Promise.resolve([]),
    ]);
    // TSS_TicketSLA is a dependent snapshot. A deleted Ticket must not remain
    // visible in the SLA Event page as an orphaned row.
    if (!ticket) return undefined;
    // SLA Event is backed by TSS_TicketSLA. A Ticket-owned legacy snapshot
    // alone is not an SLA Event record and must not create a synthetic row.
    const source = stored;
    if (!source) return undefined;
    const events = source.id
      ? await this.ticketSlaEvents.getByTicketSlaId(source.id, ticketId)
      : [];
    const snapshot = await this.hydrate(source, this.withProjectName(ticket, projectOptions), policies, undefined, events);
    const restoredSnapshot = this.restoreWorkflowState(snapshot, events);
    return {
      snapshot: restoredSnapshot,
      events: events.map((event) => ({
        ...event,
        ticketCode: restoredSnapshot.ticketCode,
        projectId: restoredSnapshot.projectId,
        projectCode: restoredSnapshot.projectCode,
        projectName: restoredSnapshot.projectName,
      })),
    };
  }

  public async loadAll(): Promise<readonly ITicketSlaAggregate[]> {
    const startedAt = Date.now();
    const [tickets, snapshots, policies, allEvents, projectOptions, calendars] = await Promise.all([
      this.tickets.getAll(),
      this.ticketSlas.getAll(),
      this.policies.getAll(),
      this.ticketSlaEvents.getAll ? this.ticketSlaEvents.getAll() : Promise.resolve(undefined),
      this.mappings.getProjectOptions ? this.mappings.getProjectOptions() : Promise.resolve([]),
      this.calendars ? this.calendars.getAll() : Promise.resolve<readonly IBusinessCalendar[]>([]),
    ]);
    const enrichedTickets = tickets.map((ticket) => this.withProjectName(ticket, projectOptions));
    const ticketsById = new Map<number, ISlaTicketRecord>(
      enrichedTickets.map((ticket) => [ticket.id, ticket]),
    );
    const snapshotsByTicketId = new Map<number, ITicketSlaSnapshot>(
      snapshots.map((snapshot) => [snapshot.ticketId, snapshot]),
    );
    // Only join SLA snapshots to Tickets that still exist. This prevents
    // deleted TSS_Tickets from leaving stale rows in SLA Event.
    const ticketIds = new Set<number>(
      snapshots
        .filter((snapshot) => ticketsById.has(snapshot.ticketId))
        .map((snapshot) => snapshot.ticketId),
    );
    // Calendar definitions are immutable catalog data for this read. Load them
    // once and let every hydrated snapshot reuse the same map; calling
    // calendars.getById() inside the ticket loop creates an N+1 waterfall.
    const calendarById = new Map(calendars.map((calendar) => [calendar.id, calendar]));
    let fallbackSlaCount = 0;
    const aggregates = await Promise.all(Array.from(ticketIds).map(async (ticketId) => {
      const ticket = ticketsById.get(ticketId);
      const stored = snapshotsByTicketId.get(ticketId);
      if (!stored) return undefined;
      if (!ticket?.sla) fallbackSlaCount += 1;
      const events = stored.id
        ? allEvents
          ? allEvents.filter((event: ITicketSlaEvent) => event.ticketSlaId === stored.id)
          : await this.ticketSlaEvents.getByTicketSlaId(stored.id, stored.ticketId)
        : [];
      const snapshot = await this.hydrate(stored, ticket, policies, calendarById, events);
      const restoredSnapshot = this.restoreWorkflowState(snapshot, events);
      return {
        snapshot: restoredSnapshot,
        events: events.map((event: ITicketSlaEvent) => ({
          ...event,
          ticketCode: restoredSnapshot.ticketCode,
          projectId: restoredSnapshot.projectId,
          projectCode: restoredSnapshot.projectCode,
          projectName: restoredSnapshot.projectName,
        })),
      };
    }));
    const result = aggregates.filter((item) => !!item) as ITicketSlaAggregate[];
    console.info("[SLA_QUERY_TELEMETRY]", JSON.stringify({
      timestamp: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      rbacRequestCount: 0,
      ticketSharePointCount: tickets.length,
      ticketSlaSnapshotCount: snapshots.length,
      eventSharePointCount: allEvents?.length || 0,
      scopeFilteredCount: 0,
      fallbackSlaCount,
      returnedAggregateCount: result.length,
      calendarRequestCount: this.calendars ? 1 : 0,
    }));
    return result;
  }

  private withProjectName(
    ticket: ISlaTicketRecord | undefined,
    projects: readonly ISlaProjectOption[],
  ): ISlaTicketRecord | undefined {
    if (!ticket || (ticket.projectName && ticket.projectCode)) return ticket;
    const project = projects.find((item) => item.id === ticket.projectId);
    return project ? {
      ...ticket,
      projectCode: ticket.projectCode || project.code,
      projectName: ticket.projectName || project.name || project.code,
    } : ticket;
  }

  public async save(aggregate: ITicketSlaAggregate): Promise<ITicketSlaAggregate> {
    const saved = await this.integration.persistAggregate(aggregate);
    if (saved.snapshot.projection) {
      await this.tickets.updateSla(
        saved.snapshot.ticketId,
        saved.snapshot.projection,
        {
          firstResponseAt: saved.snapshot.actuals.firstResponseAt,
          onsiteAt: saved.snapshot.actuals.onsiteAt,
          workaroundAt: saved.snapshot.actuals.workaroundAt,
          resolvedAt: saved.snapshot.actuals.resolvedAt,
          closedAt: saved.snapshot.actuals.closedAt,
        },
      );
    }
    await this.syncTicketPauseStatus(saved.snapshot);
    return saved;
  }

  public async recoverClosedTicketSla(
    ticketId: number,
    actor = "SLA Recovery",
  ): Promise<ITicketSlaAggregate> {
    const [ticket, aggregate] = await Promise.all([
      this.tickets.getById(ticketId),
      this.loadByTicketId(ticketId),
    ]);
    if (!ticket) throw new Error(`Ticket #${ticketId} was not found.`);
    if (ticket.status !== "Closed") {
      throw new Error(`Ticket #${ticketId} is not Closed; terminal SLA recovery is not applicable.`);
    }
    if (!aggregate) throw new Error(`Ticket #${ticketId} has no persisted SLA.`);
    const closedAt = ticket.closedAt || aggregate.snapshot.actuals.closedAt;
    if (!closedAt) throw new Error(`Ticket #${ticketId} is Closed but has no ClosedAt timestamp.`);
    const resolvedAt = ticket.resolvedAt || aggregate.snapshot.actuals.resolvedAt || closedAt;
    const calendar = createSlaProjectionCalendar(aggregate.snapshot.calendarSnapshot);
    let repaired = this.recoveryLifecycle.recordResolved(
      aggregate,
      resolvedAt,
      actor,
      calendar,
    );
    repaired = this.recoveryLifecycle.recordMilestone(
      repaired,
      "Closed",
      closedAt,
      actor,
      calendar,
    );
    return this.save(repaired);
  }

  private async syncTicketPauseStatus(snapshot: ITicketSlaSnapshot): Promise<void> {
    if (!this.tickets.updateStatus) return;
    const ticket = await this.tickets.getById(snapshot.ticketId);
    if (!ticket || ticket.status === "Resolved" || ticket.status === "Closed" || ticket.status === "Cancelled") return;

    const pause = snapshot.activePause;
    if (pause?.status === "Approved") {
      const waitingReason = pause.ticketStatus === "ApprovedHold" ? "ApprovedHold" : "Customer";
      if (ticket.status === "InProgress") {
        await this.tickets.updateStatus(snapshot.ticketId, "Waiting", waitingReason, ticket.status);
      }
      return;
    }

    if (!pause && !snapshot.projection?.pauseReason && ticket.status === "Waiting") {
      await this.tickets.updateStatus(snapshot.ticketId, "InProgress", undefined, ticket.status);
    }
  }

  public async getRecalculationCatalog(): Promise<ISlaRecalculationCatalog> {
    const [policies, mappings] = await Promise.all([
      this.policies.getAll(),
      this.mappings.getAll(),
    ]);
    return { policies, mappings };
  }

  public async getNotificationRecipients(
    ticketId: number,
    targets: readonly SlaWarningRecipientTarget[],
  ): Promise<ISlaRecipientContext> {
    if (!this.recipientResolver) return { targets: {} };
    const ticket = await this.tickets.getById(ticketId);
    return ticket
      ? this.recipientResolver.resolve(ticket, targets)
      : { targets: {} };
  }

  public resolveNotificationRecipientIdentities(
    emails: readonly string[],
  ): Promise<readonly ISlaRecipientIdentity[]> {
    return this.recipientResolver
      ? this.recipientResolver.resolveIdentities(emails)
      : Promise.resolve(emails
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean)
        .map((email) => ({ email })));
  }

  private async hydrate(
    stored: ITicketSlaSnapshot,
    ticket: ISlaTicketRecord | undefined,
    policies: readonly ISlaPolicyAdministrationRecord[],
    calendarById?: ReadonlyMap<number, IBusinessCalendar>,
    events: readonly ITicketSlaEvent[] = [],
  ): Promise<ITicketSlaSnapshot> {
    const hydrated = !ticket ? stored : {
      ...stored,
      ticketCode: ticket.ticketCode,
      projectId: ticket.projectId,
      projectCode: ticket.projectCode || stored.projectCode,
      projectName: ticket.projectName || stored.projectName,
      severity: ticket.severity || stored.severity,
      ticketStatus: ticket.status,
      primaryAssigneeEmail: ticket.primaryAssigneeEmail,
      createdByEmail: ticket.createdByEmail,
      policyId: ticket.sla?.policy.id || stored.policyId,
      projection: ticket.sla || stored.projection,
      state: stored.state,
      actuals: {
        ...stored.actuals,
        firstResponseAt: ticket.firstResponseAt || stored.actuals.firstResponseAt,
        onsiteAt: ticket.onsiteAt || stored.actuals.onsiteAt,
        workaroundAt: ticket.workaroundAt || stored.actuals.workaroundAt,
        resolvedAt: ticket.resolvedAt || stored.actuals.resolvedAt,
        closedAt: ticket.closedAt || stored.actuals.closedAt,
      },
      createdAt: stored.createdAt,
    };
    if (!hydrated.policyId) return hydrated;
    const policy = policies.find((candidate) => candidate.id === hydrated.policyId);
    if (!policy) return hydrated;
    const businessCalendar = policy.businessCalendarId
      ? calendarById
        ? calendarById.get(policy.businessCalendarId)
        : this.calendars ? await this.calendars.getById(policy.businessCalendarId) : undefined
      : undefined;
    const projection = this.applyPersistedDueAt(
      hydrated.projection || this.rehydrateProjection(
        hydrated,
        policy,
        businessCalendar,
        this.resolveProjectionStartedAt(hydrated, ticket, events),
      ),
      hydrated.persistedDueAt,
    );
    return {
      ...hydrated,
      projection,
      calendarSnapshot: businessCalendar && !hydrated.calendarSnapshot
        ? this.calendarSnapshot(businessCalendar)
        : hydrated.calendarSnapshot,
    };
  }

  /**
   * Rebuilds transient pause workflow state from the immutable event audit.
   * TSS_TicketSLA stores the timer snapshot, while pause requester/decision
   * metadata lives in TSS_TicketSLAEvents and must survive a page refresh.
   */
  private restoreWorkflowState(
    snapshot: ITicketSlaSnapshot,
    events: readonly ITicketSlaEvent[],
  ): ITicketSlaSnapshot {
    let restored = snapshot;
    const ordered = [...events].sort((left, right) =>
      left.occurredAt.getTime() - right.occurredAt.getTime());

    ordered.forEach((event) => {
      const audit = this.parseAuditSnapshot(event.newValueJson);
      if (!audit) return;
      const restartedAt = event.type === "TICKET_REOPENED"
        ? this.parseDate(audit.startedAt)
        : undefined;
      const isRestart = !!restartedAt &&
        Math.abs(restartedAt.getTime() - event.occurredAt.getTime()) <= 1000;
      const hasActivePause = Object.prototype.hasOwnProperty.call(audit, "activePause");
      const nextState = this.parseLifecycleState(audit.state);
      const nextPauseHistory = Array.isArray(audit.pauseHistory)
        ? audit.pauseHistory
          .map((item) => this.parsePauseRecord(item))
          .filter((item): item is ISlaPauseRecord => !!item)
        : restored.pauseHistory;
      const nextActivePause = hasActivePause
        ? this.parsePauseRecord(audit.activePause)
        : restored.activePause;
      const nextActuals = this.parseActuals(audit.actuals);
      const hasPauseReason = Object.prototype.hasOwnProperty.call(audit, "pauseReason");
      const pauseReason = typeof audit.pauseReason === "string"
        ? audit.pauseReason as NonNullable<ITicketSlaSnapshot["projection"]>["pauseReason"]
        : undefined;
      restored = {
        ...restored,
        ...(nextState ? { state: nextState } : {}),
        ...(hasActivePause ? { activePause: nextActivePause } : {}),
        projection: restored.projection
          ? isRestart
            ? {
              ...restored.projection,
              startedAt: restartedAt,
              pauseReason: undefined,
              clocks: Object.keys(restored.projection.clocks).reduce<NonNullable<ITicketSlaSnapshot["projection"]>["clocks"]>((clocks, key) => {
                const target = key as keyof NonNullable<ITicketSlaSnapshot["projection"]>["clocks"];
                const clock = restored.projection?.clocks[target];
                if (clock) clocks[target] = {
                  ...clock,
                  clock: { startedAt: restartedAt!, pausedMinutes: 0 },
                };
                return clocks;
              }, {}),
            }
            : hasPauseReason ? { ...restored.projection, pauseReason } : restored.projection
          : restored.projection,
        pauseHistory: nextPauseHistory,
        actuals: isRestart ? nextActuals || {} : nextActuals ? { ...restored.actuals, ...nextActuals } : restored.actuals,
        updatedAt: event.occurredAt > restored.updatedAt ? event.occurredAt : restored.updatedAt,
      };
    });
    // Older SLA events may have persisted the physical PAUSE choice without
    // the full activePause object in NewValueJson. Reconstruct the approved
    // pause from the pause event so an admin can still see/resume it after a
    // reload. Pause is workflow metadata, not the durable SlaStatus.
    const latestPauseLifecycleEvent = [...events]
      .sort((left, right) => right.occurredAt.getTime() - left.occurredAt.getTime())
      .find((event) => [
        "SLA_PAUSE_REQUESTED",
        "SLA_PAUSE_APPROVED",
        "SLA_PAUSED",
        "SLA_PAUSE_REJECTED",
        "SLA_RESUMED",
      ].indexOf(event.type) >= 0);

    if (latestPauseLifecycleEvent &&
      (latestPauseLifecycleEvent.type === "SLA_RESUMED" || latestPauseLifecycleEvent.type === "SLA_PAUSE_REJECTED")) {
      restored = {
        ...restored,
        activePause: undefined,
        projection: restored.projection
          ? { ...restored.projection, pauseReason: undefined }
          : restored.projection,
      };
    }

    if (!restored.activePause && latestPauseLifecycleEvent?.type === "SLA_PAUSED") {
      const pausedEvent = latestPauseLifecycleEvent;
      if (pausedEvent) {
        restored = {
          ...restored,
          activePause: {
            requestKey: `${restored.ticketId}:legacy-pause:${pausedEvent.occurredAt.toISOString()}`,
            status: "Approved",
            ticketStatus: "WaitingCustomer",
            reason: pausedEvent.detail || "Đã tạm dừng SLA",
            requestedBy: {
              id: "legacy-pause-requester",
              displayName: pausedEvent.actor || "Người yêu cầu",
              role: "SupportEngineer",
            },
            requestedAt: pausedEvent.occurredAt,
            decidedBy: {
              id: "legacy-pause-approver",
              displayName: pausedEvent.actor || "Người phê duyệt",
              role: "SlaAdmin",
            },
            decidedAt: pausedEvent.occurredAt,
            pausedAt: pausedEvent.occurredAt,
          },
          projection: restored.projection && !restored.projection.pauseReason
            ? { ...restored.projection, pauseReason: "PendingCustomer" }
            : restored.projection,
        };
      }
    }
    if (!restored.activePause && latestPauseLifecycleEvent?.type === "SLA_PAUSE_REQUESTED") {
      const requestedEvent = latestPauseLifecycleEvent;
      if (requestedEvent) {
        restored = {
          ...restored,
          activePause: {
            requestKey: `${restored.ticketId}:legacy-pause-request:${requestedEvent.occurredAt.toISOString()}`,
            status: "PendingApproval",
            ticketStatus: "WaitingCustomer",
            reason: requestedEvent.detail || "Yêu cầu tạm dừng SLA",
            requestedBy: {
              id: "legacy-pause-requester",
              displayName: requestedEvent.actor || "Người yêu cầu",
              role: "SupportEngineer",
            },
            requestedAt: requestedEvent.occurredAt,
          },
        };
      }
    }
    return restored;
  }

  private parseAuditSnapshot(value?: string): Record<string, unknown> | undefined {
    if (!value) return undefined;
    try {
      const parsed: unknown = this.parseJsonNote(value);
      if (!parsed || typeof parsed !== "object") return undefined;
      const record = parsed as Record<string, unknown>;
      if (record.snapshot && typeof record.snapshot === "object") {
        return record.snapshot as Record<string, unknown>;
      }
      return record;
    } catch {
      return undefined;
    }
  }

  /** SharePoint Note fields may return JSON inside a rich-text HTML wrapper. */
  private parseJsonNote(value: string): unknown {
    const candidates = [
      value.trim(),
      value
        .replace(/<[^>]*>/g, "")
        .replace(/&quot;/g, '"')
        .replace(/&#34;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&apos;/g, "'")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&amp;/g, "&")
        .trim(),
    ];
    for (const candidate of candidates) {
      try {
        return JSON.parse(candidate);
      } catch (_error) {
        const start = candidate.indexOf("{");
        const end = candidate.lastIndexOf("}");
        if (start >= 0 && end > start) {
          try {
            return JSON.parse(candidate.slice(start, end + 1));
          } catch (_nestedError) {
            // Try the next representation.
          }
        }
      }
    }
    return undefined;
  }

  private parseLifecycleState(value: unknown): TicketSlaLifecycleState | undefined {
    return typeof value === "string" &&
      (TICKET_SLA_LIFECYCLE_STATES as readonly string[]).includes(value)
      ? value as TicketSlaLifecycleState
      : undefined;
  }

  private parseActuals(value: unknown): ITicketSlaSnapshot["actuals"] | undefined {
    if (!value || typeof value !== "object") return undefined;
    const source = value as Record<string, unknown>;
    const result: ITicketSlaSnapshot["actuals"] = {};
    const firstResponseAt = this.parseDate(source.firstResponseAt);
    const onsiteAt = this.parseDate(source.onsiteAt);
    const workaroundAt = this.parseDate(source.workaroundAt);
    const resolvedAt = this.parseDate(source.resolvedAt);
    const cancelledAt = this.parseDate(source.cancelledAt);
    if (firstResponseAt) result.firstResponseAt = firstResponseAt;
    if (onsiteAt) result.onsiteAt = onsiteAt;
    if (workaroundAt) result.workaroundAt = workaroundAt;
    if (resolvedAt) result.resolvedAt = resolvedAt;
    if (cancelledAt) result.cancelledAt = cancelledAt;
    if (typeof source.responseMinutesActual === "number") {
      result.responseMinutesActual = source.responseMinutesActual;
    }
    if (typeof source.resolutionMinutesActual === "number") {
      result.resolutionMinutesActual = source.resolutionMinutesActual;
    }
    return Object.keys(result).length ? result : undefined;
  }

  private parsePauseRecord(value: unknown): ISlaPauseRecord | undefined {
    if (!value || typeof value !== "object") return undefined;
    const source = value as Record<string, unknown>;
    const requestedBy = source.requestedBy;
    if (typeof source.requestKey !== "string" ||
      typeof source.status !== "string" ||
      typeof source.ticketStatus !== "string" ||
      typeof source.reason !== "string" ||
      !requestedBy || typeof requestedBy !== "object") {
      return undefined;
    }
    const actor = requestedBy as Record<string, unknown>;
    if (typeof actor.id !== "string" || typeof actor.displayName !== "string" ||
      typeof actor.role !== "string") return undefined;
    const requestedAt = this.parseDate(source.requestedAt);
    if (!requestedAt) return undefined;
    return {
      requestKey: source.requestKey,
      status: source.status as ISlaPauseRecord["status"],
      ticketStatus: source.ticketStatus as ISlaPauseRecord["ticketStatus"],
      reason: source.reason,
      requestedBy: {
        id: actor.id,
        displayName: actor.displayName,
        role: actor.role as ISlaPauseRecord["requestedBy"]["role"],
      },
      requestedAt,
      decidedBy: this.parseActor(source.decidedBy),
      decidedAt: this.parseDate(source.decidedAt),
      decisionNote: typeof source.decisionNote === "string" ? source.decisionNote : undefined,
      pausedAt: this.parseDate(source.pausedAt),
      resumedBy: this.parseActor(source.resumedBy),
      resumedAt: this.parseDate(source.resumedAt),
    };
  }

  private parseActor(value: unknown): ISlaPauseRecord["requestedBy"] | undefined {
    if (!value || typeof value !== "object") return undefined;
    const actor = value as Record<string, unknown>;
    if (typeof actor.id !== "string" || typeof actor.displayName !== "string" ||
      typeof actor.role !== "string") return undefined;
    return {
      id: actor.id,
      displayName: actor.displayName,
      role: actor.role as ISlaPauseRecord["requestedBy"]["role"],
    };
  }

  private parseDate(value: unknown): Date | undefined {
    if (value instanceof Date) return value;
    if (typeof value !== "string" && typeof value !== "number") return undefined;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date;
  }

  private resolveProjectionStartedAt(
    snapshot: ITicketSlaSnapshot,
    ticket: ISlaTicketRecord | undefined,
    events: readonly ITicketSlaEvent[],
  ): Date {
    // TSS_TicketSLA.Created is persistence time; it is not the SLA business start.
    const startEvent = [...events]
      .filter((event) => event.type === "SLA_STARTED" || event.type === "TICKET_REOPENED")
      .sort((left, right) => right.occurredAt.getTime() - left.occurredAt.getTime())[0];
    const auditedStartedAt = startEvent
      ? this.parseDate(this.parseAuditSnapshot(startEvent.newValueJson)?.startedAt)
      : undefined;
    return auditedStartedAt || startEvent?.occurredAt || ticket?.createdAt || snapshot.createdAt;
  }

  private rehydrateProjection(
    snapshot: ITicketSlaSnapshot,
    policy: ISlaPolicyAdministrationRecord,
    businessCalendar?: IBusinessCalendar,
    startedAt = snapshot.createdAt,
  ): ITicketSla {
    const targetMinutes: Partial<Record<typeof TICKET_SLA_TARGETS[number], number | undefined>> = {
      response: policy.responseMinutes,
      onsite: policy.onsiteMinutes,
      workaround: policy.workaroundMinutes,
      resolution: policy.resolutionMinutes,
    };
    const clocks = TICKET_SLA_TARGETS.reduce<ITicketSla["clocks"]>((result, target) => {
      const minutes = targetMinutes[target];
      if (typeof minutes === "number" && minutes > 0) {
        result[target] = {
          target,
          targetMinutes: minutes,
          dueAt: snapshot.persistedDueAt?.[target] ||
            new Date(startedAt.getTime() + minutes * 60 * 1000),
          clock: { startedAt, pausedMinutes: 0 },
        };
      }
      return result;
    }, {});
    return {
      policy: {
        id: policy.id,
        code: policy.code,
        revisionLabel: policy.revisionLabel,
        version: policy.version,
        warningPercent: 30,
        riskPercent: 50,
      },
      calendarType: policy.calendarType,
      startedAt,
      clocks,
    };
  }

  private applyPersistedDueAt(
    projection: ITicketSla,
    dueAt: ITicketSlaSnapshot["persistedDueAt"],
  ): ITicketSla {
    if (!dueAt) return projection;
    const clocks = Object.keys(projection.clocks).reduce<ITicketSla["clocks"]>((result, key) => {
      const target = key as keyof ITicketSla["clocks"];
      const clock = projection.clocks[target];
      if (clock) result[target] = { ...clock, dueAt: dueAt[target] || clock.dueAt };
      return result;
    }, {});
    return { ...projection, clocks };
  }

  private calendarSnapshot(calendar: IBusinessCalendar): NonNullable<ITicketSlaSnapshot["calendarSnapshot"]> {
    return {
      id: calendar.id,
      code: calendar.code,
      name: calendar.name,
      timeZone: calendar.timeZone,
      workingPeriods: calendar.workingPeriods.map((period) => ({ ...period })),
      holidays: calendar.holidays.map((holiday) => ({ ...holiday })),
      specialWorkdays: (calendar.specialWorkdays || []).map((holiday) => ({ ...holiday })),
    };
  }

}
