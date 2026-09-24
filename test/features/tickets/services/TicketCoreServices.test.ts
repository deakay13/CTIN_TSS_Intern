import { BusinessHoursSlaCalendar, SlaClockService, type ISlaCalendar, TicketNumberService, type ITicketNumberRepository, type ITicketNumberCounterRepository } from "@features/tickets";
import { TicketAssignmentCoordinator } from "@features/tickets/services/TicketAssignmentCoordinator";
import { TicketPostCommitEffects } from "@features/tickets/services/TicketPostCommitEffects";
import {
  TicketSlaTransitionCoordinator,
  operationKey,
  parsePayload,
  ticketAlreadyHasChanges,
} from "@features/tickets/services/TicketSlaTransitionCoordinator";
import TicketCatalogValidationService from "@features/tickets/services/TicketCatalogValidationService";
import type { ISupportCatalogManagement } from "@features/supportCatalog";

class FakeTicketNumberRepository implements ITicketNumberRepository {
  public constructor(private readonly occupied: readonly string[], private readonly latestSequence?: number) {}
  public async exists(ticketNumber: string): Promise<boolean> {
    return this.occupied.indexOf(ticketNumber) >= 0;
  }
  public async findLatestSequence(_prefix: string): Promise<number> {
    return this.latestSequence ?? 0;
  }
}

/** In-memory stand-in for the ETag-guarded SharePoint counter list. */
class FakeTicketNumberCounterRepository implements ITicketNumberCounterRepository {
  private readonly values = new Map<string, number>();
  public callsByKey = new Map<string, number>();
  public advanceToCalls: Array<{ counterKey: string; minimum: number }> = [];

  public async incrementAndGet(counterKey: string): Promise<number> {
    this.callsByKey.set(counterKey, (this.callsByKey.get(counterKey) || 0) + 1);
    const next = (this.values.get(counterKey) || 0) + 1;
    this.values.set(counterKey, next);
    return next;
  }

  public async advanceTo(counterKey: string, minimum: number): Promise<void> {
    this.advanceToCalls.push({ counterKey, minimum });
    const current = this.values.get(counterKey) || 0;
    if (current < minimum) this.values.set(counterKey, minimum);
  }
}

describe("Tickets - Core Services Suite", () => {
  describe("BusinessHoursSlaCalendar", () => {
    it("carries SLA time across non-working hours and configured holidays", () => {
      const calendar = new BusinessHoursSlaCalendar({
        workingWeekdays: [1, 2, 3, 4, 5],
        workdayStartsAtMinute: 8 * 60,
        workdayEndsAtMinute: 17 * 60,
        holidays: ["2026-07-21"],
      });

      const deadline = calendar.addWorkingMinutes(new Date(2026, 6, 20, 16, 30), 120);
      expect(deadline).toEqual(new Date(2026, 6, 22, 9, 30));
    });

    it("counts only configured working minutes between two timestamps", () => {
      const calendar = new BusinessHoursSlaCalendar({
        workingWeekdays: [1, 2, 3, 4, 5],
        workdayStartsAtMinute: 8 * 60,
        workdayEndsAtMinute: 17 * 60,
        holidays: ["2026-07-21"],
      });

      expect(
        calendar.getWorkingMinutesBetween(
          new Date(2026, 6, 20, 16, 30),
          new Date(2026, 6, 22, 9, 30),
        ),
      ).toBe(120);
    });
  });

  describe("SlaClockService", () => {
    const openedAt = new Date("2026-07-22T00:00:00.000Z");

    it("calculates an always-on deadline from the policy target", () => {
      const service = new SlaClockService();
      const deadline = service.calculateDeadline({
        openedAt,
        targetMinutes: 90,
        calendar: { kind: "AlwaysOn" },
      });
      expect(deadline.toISOString()).toBe("2026-07-22T01:30:00.000Z");
    });

    it("delegates a business-hours deadline to the selected calendar", () => {
      const calendar: ISlaCalendar = {
        kind: "BusinessHours",
        addWorkingMinutes: jest.fn().mockReturnValue(new Date("2026-07-23T01:00:00.000Z")),
      };
      const service = new SlaClockService();
      const deadline = service.calculateDeadline({
        openedAt,
        targetMinutes: 60,
        calendar,
      });
      expect(calendar.addWorkingMinutes).toHaveBeenCalledWith(openedAt, 60);
      expect(deadline.toISOString()).toBe("2026-07-23T01:00:00.000Z");
    });

    it("excludes a paused interval from elapsed time", () => {
      const service = new SlaClockService();
      const paused = service.pause({ startedAt: openedAt, pausedMinutes: 0 }, new Date("2026-07-22T00:20:00.000Z"));
      const resumed = service.resume(paused, new Date("2026-07-22T00:50:00.000Z"));
      expect(service.getElapsedMinutes(resumed, new Date("2026-07-22T01:20:00.000Z"))).toBe(50);
    });

    it("reports on-track, risk, and breach at configured thresholds", () => {
      const service = new SlaClockService();
      expect(service.getState({ elapsedMinutes: 49, targetMinutes: 100, warningPercent: 30, riskPercent: 50 })).toBe("OnTrack");
      expect(service.getState({ elapsedMinutes: 50, targetMinutes: 100, warningPercent: 30, riskPercent: 50 })).toBe("AtRisk");
      expect(service.getState({ elapsedMinutes: 80, targetMinutes: 100, warningPercent: 30, riskPercent: 50 })).toBe("AtRisk");
      expect(service.getState({ elapsedMinutes: 100, targetMinutes: 100, warningPercent: 30, riskPercent: 50 })).toBe("Breached");
    });
  });

  describe("TicketNumberService", () => {
    it("formats a number from an explicit prefix, date, and sequence", async () => {
      const service = new TicketNumberService(new FakeTicketNumberRepository([]));
      await expect(
        service.allocate({
          prefix: "TSS",
          occurredAt: new Date("2026-07-22T00:00:00.000Z"),
          initialSequence: 7,
        }),
      ).resolves.toBe("TSS-202607-0007");
    });

    it("retries the next sequence when a generated number already exists", async () => {
      const service = new TicketNumberService(new FakeTicketNumberRepository(["TSS-202607-0007"]));
      await expect(
        service.allocate({
          prefix: "TSS",
          occurredAt: new Date("2026-07-22T00:00:00.000Z"),
          initialSequence: 7,
        }),
      ).resolves.toBe("TSS-202607-0008");
    });

    it("allocates from a per-month counter in a single call when one is configured", async () => {
      const counter = new FakeTicketNumberCounterRepository();
      const service = new TicketNumberService(new FakeTicketNumberRepository([]), counter);
      const ticketNumber = await service.allocate({
        prefix: "TSS",
        occurredAt: new Date("2026-07-22T00:00:00.000Z"),
        initialSequence: 1,
      });
      expect(ticketNumber).toBe("TSS-202607-0001");
      expect(counter.callsByKey.get("TSS-202607")).toBe(1);
    });

    it("keeps monotonically increasing counter values distinct across sequential allocations in the same month", async () => {
      const counter = new FakeTicketNumberCounterRepository();
      const service = new TicketNumberService(new FakeTicketNumberRepository([]), counter);
      const occurredAt = new Date("2026-07-22T00:00:00.000Z");
      const first = await service.allocate({ prefix: "TSS", occurredAt, initialSequence: 1 });
      const second = await service.allocate({ prefix: "TSS", occurredAt, initialSequence: 1 });
      expect(first).toBe("TSS-202607-0001");
      expect(second).toBe("TSS-202607-0002");
    });

    it("skips a counter value the Ticket list already holds and keeps drawing from the counter", async () => {
      // Defense-in-depth: if the counter and the Ticket list ever drift (e.g. a
      // manual data fix), the service must not hand out a code that collides.
      const counter = new FakeTicketNumberCounterRepository();
      const repository = new FakeTicketNumberRepository(["TSS-202607-0001"]);
      const service = new TicketNumberService(repository, counter);
      const ticketNumber = await service.allocate({
        prefix: "TSS",
        occurredAt: new Date("2026-07-22T00:00:00.000Z"),
        initialSequence: 1,
      });
      expect(ticketNumber).toBe("TSS-202607-0002");
      expect(counter.callsByKey.get("TSS-202607")).toBe(2);
    });

    it("fast-forwards a counter that fell behind pre-existing Tickets instead of exhausting maxAttempts", async () => {
      // Reproduces the real incident: a counter that kept incrementing during
      // earlier failed attempts (or a month with legacy Tickets predating the
      // counter) sits far below the real max. Without the fast-forward, this
      // would collide on every one of the 5 default attempts and fail outright.
      const occupied = Array.from({ length: 10 }, (_, index) => `TSS-202607-${String(index + 1).padStart(4, "0")}`);
      const repository = new FakeTicketNumberRepository(occupied, 10);
      const counter = new FakeTicketNumberCounterRepository();

      const service = new TicketNumberService(repository, counter);
      const ticketNumber = await service.allocate({
        prefix: "TSS",
        occurredAt: new Date("2026-07-22T00:00:00.000Z"),
        initialSequence: 1,
      });

      expect(ticketNumber).toBe("TSS-202607-0011");
      expect(counter.advanceToCalls).toEqual([{ counterKey: "TSS-202607", minimum: 10 }]);
      expect(counter.callsByKey.get("TSS-202607")).toBe(2);
    });

    it("does not fast-forward when the real max is not actually ahead of the counter", async () => {
      const repository = new FakeTicketNumberRepository(["TSS-202607-0001"], 0);
      const counter = new FakeTicketNumberCounterRepository();

      const service = new TicketNumberService(repository, counter);
      await service.allocate({ prefix: "TSS", occurredAt: new Date("2026-07-22T00:00:00.000Z"), initialSequence: 1 });

      expect(counter.advanceToCalls).toEqual([]);
    });
  });

  describe("TicketAssignmentCoordinator", () => {
    const actor = { userId: "lead", email: "lead@ctin.vn", roles: [] as string[] };
    const command = { ticketId: 1, teamId: 3, assigneeId: "engineer@ctin.vn", collaboratorIds: ["collaborator@ctin.vn"], actor, occurredAt: new Date("2026-08-16T00:00:00.000Z"), correlationId: "assign-1", expectedVersion: "2" };
    const ticket = { id: 1, ticketCode: "TSS-1", version: "2", status: "Triage" } as any;

    it("writes the pending assignment ledger before reconciling participants", async () => {
      const appendActivity = jest.fn().mockResolvedValue({ id: 81, version: "1", persistenceState: "Pending" });
      const update = jest.fn().mockResolvedValue({ ...ticket, status: "Assigned", version: "3" });
      const synchronizeAssignmentParticipants = jest.fn().mockResolvedValue(undefined);
      const updateActivityPersistenceState = jest.fn().mockResolvedValue(undefined);
      const store = { getById: jest.fn().mockResolvedValue(ticket), update, appendActivity, synchronizeAssignmentParticipants, updateActivityPersistenceState };
      const effects = new TicketPostCommitEffects({ signalMilestone: jest.fn() } as any, { notify: jest.fn().mockResolvedValue(undefined) } as any, jest.fn());
      const coordinator = new TicketAssignmentCoordinator(store as any, { canPerform: jest.fn().mockResolvedValue(true) } as any, { validate: jest.fn().mockResolvedValue({ allowed: true }) }, effects, appendActivity, () => "3");

      await expect(coordinator.assign(command)).resolves.toMatchObject({ ok: true, value: { status: "Assigned" } });
      expect(appendActivity).toHaveBeenCalledWith(1, "Assign", command, ticket, expect.any(String), undefined, undefined, undefined, "assignment:1:assign-1", "Pending");
      expect(synchronizeAssignmentParticipants).toHaveBeenCalledWith(1, "engineer@ctin.vn", ["collaborator@ctin.vn"]);
      expect(updateActivityPersistenceState).toHaveBeenCalledWith(81, "Completed", "1");
    });

    it("does not reconcile participants when the Ticket update conflicts", async () => {
      const appendActivity = jest.fn().mockResolvedValue({ id: 81, version: "1", persistenceState: "Pending" });
      const synchronizeAssignmentParticipants = jest.fn();
      const store = { getById: jest.fn().mockResolvedValue(ticket), update: jest.fn().mockRejectedValue(new Error("ConcurrencyConflict")), appendActivity, synchronizeAssignmentParticipants, updateActivityPersistenceState: jest.fn().mockResolvedValue(undefined) };
      const effects = new TicketPostCommitEffects({ signalMilestone: jest.fn() } as any, { notify: jest.fn() } as any, jest.fn());
      const coordinator = new TicketAssignmentCoordinator(store as any, { canPerform: jest.fn().mockResolvedValue(true) } as any, { validate: jest.fn().mockResolvedValue({ allowed: true }) }, effects, appendActivity, () => "3");

      await expect(coordinator.assign(command)).resolves.toMatchObject({ ok: false, code: "ConcurrencyConflict" });
      expect(synchronizeAssignmentParticipants).not.toHaveBeenCalled();
    });

    it("keeps the assignment journal pending when participant read-back fails", async () => {
      const appendActivity = jest.fn().mockResolvedValue({ id: 82, version: "1", persistenceState: "Pending" });
      const update = jest.fn().mockResolvedValue({ ...ticket, status: "Assigned", version: "3" });
      const synchronizeAssignmentParticipants = jest.fn().mockRejectedValue(new Error("participant synchronization read-back failed"));
      const updateActivityPersistenceState = jest.fn().mockResolvedValue(undefined);
      const store = { getById: jest.fn().mockResolvedValue(ticket), update, appendActivity, synchronizeAssignmentParticipants, updateActivityPersistenceState };
      const effects = new TicketPostCommitEffects({ signalMilestone: jest.fn() } as any, { notify: jest.fn() } as any, jest.fn());
      const coordinator = new TicketAssignmentCoordinator(store as any, { canPerform: jest.fn().mockResolvedValue(true) } as any, { validate: jest.fn().mockResolvedValue({ allowed: true }) }, effects, appendActivity, () => "3");

      await expect(coordinator.assign(command)).resolves.toMatchObject({
        ok: true,
        code: "CompletedWithWarnings",
        warning: expect.stringContaining("đồng bộ người tham gia đang chờ xử lý"),
      });
      expect(updateActivityPersistenceState).not.toHaveBeenCalled();
    });
  });

  describe("TicketPostCommitEffects", () => {
    const ticket = { id: 17, ticketCode: "TSS-17" } as any;
    const command = {
      ticketId: 17,
      actor: { userId: "lead", email: "lead@ctin.vn", roles: [] as string[] },
      occurredAt: new Date("2026-08-16T00:00:00.000Z"),
      correlationId: "post-commit-17",
    };

    it("keeps the committed Ticket successful and reports warnings for failed side effects", async () => {
      const effects = new TicketPostCommitEffects(
        { signalMilestone: jest.fn().mockRejectedValue(new Error("sla")) } as any,
        { notify: jest.fn().mockRejectedValue(new Error("notification")) } as any,
        jest.fn().mockRejectedValue(new Error("activity")),
      );

      await expect(effects.completeTransition(command, ticket, ticket, "Resolve", "Resolved", undefined, "Resolved"))
        .resolves.toMatchObject({ ok: true, code: "CompletedWithWarnings", value: ticket });
    });

    it("uses the notification mapping without changing a successful command result", async () => {
      const notify = jest.fn().mockResolvedValue(undefined);
      const effects = new TicketPostCommitEffects(
        { signalMilestone: jest.fn().mockResolvedValue(undefined) } as any,
        { notify } as any,
        jest.fn().mockResolvedValue(undefined),
      );

      await expect(effects.completeTransition(command, ticket, ticket, "Resolve", "Resolved", undefined, "Resolved"))
        .resolves.toEqual({ ok: true, value: ticket });
      expect(notify).toHaveBeenCalledWith(expect.objectContaining({ ticketId: 17, type: "Resolved", actorId: "lead" }));
    });
  });

  describe("TicketCatalogValidationService", () => {
    const project = {
      id: 10,
      code: "HTKT-N-01",
      customerName: "North customer",
      owningRegion: "North" as const,
      customerServiceStartAt: new Date("2026-01-01T00:00:00.000Z"),
      customerServiceEndAt: new Date("2027-01-01T00:00:00.000Z"),
      isActive: true,
    };

    const createCatalog = (): jest.Mocked<ISupportCatalogManagement> => ({
      listProjects: jest.fn().mockResolvedValue([project]),
      saveProject: jest.fn(),
      listAssets: jest.fn().mockResolvedValue([{
        id: 20,
        assetCode: "AST-20",
        assetName: "Device 20",
        assetType: "Router",
        vendorName: "Cisco",
        partNumber: "PN-20",
        serialNumber: "SN-20",
        supportProjectId: project.id,
        status: "Operating",
      }]),
      saveAsset: jest.fn(),
      listCategories: jest.fn().mockResolvedValue([{ id: 30, code: "NETWORK", name: "Network", isActive: true }]),
      saveCategory: jest.fn(),
    });

    it("returns the active support project used to create a ticket", async () => {
      const service = new TicketCatalogValidationService(createCatalog());
      await expect(service.getActiveProject(project.id)).resolves.toEqual(project);
    });

    it("accepts a project after its customer-service end date", async () => {
      const catalog = createCatalog();
      catalog.listProjects.mockResolvedValue([{ ...project, customerServiceEndAt: new Date("2026-06-30T00:00:00.000Z") }]);
      const service = new TicketCatalogValidationService(catalog);
      await expect(service.getActiveProject(project.id, new Date("2026-07-22T00:00:00.000Z")))
        .resolves.toEqual(expect.objectContaining({ id: project.id }));
    });

    it("rejects a project before its customer-service start date", async () => {
      const catalog = createCatalog();
      catalog.listProjects.mockResolvedValue([{ ...project, customerServiceStartAt: new Date("2026-08-01T00:00:00.000Z") }]);
      const service = new TicketCatalogValidationService(catalog);
      await expect(service.getActiveProject(project.id, new Date("2026-07-22T00:00:00.000Z")))
        .rejects.toThrow("Support project service has not started at the ticket time.");
    });

    it("rejects a triage asset that belongs to another support project", async () => {
      const catalog = createCatalog();
      catalog.listProjects.mockResolvedValue([project, { ...project, id: project.id + 1, code: "HTKT-N-02" }]);
      const service = new TicketCatalogValidationService(catalog);
      await expect(service.validateTriageContext({ supportProjectId: project.id + 1, assetId: 20, categoryId: 30 }))
        .rejects.toThrow("Selected asset does not belong to the support project.");
    });

    it("rejects an inactive category during triage", async () => {
      const catalog = createCatalog();
      catalog.listCategories.mockResolvedValue([{ id: 30, code: "NETWORK", name: "Network", isActive: false }]);
      const service = new TicketCatalogValidationService(catalog);
      await expect(service.validateTriageContext({ supportProjectId: project.id, categoryId: 30 }))
        .rejects.toThrow("Selected support category is unavailable.");
    });

    it("rejects a retired asset during triage", async () => {
      const catalog = createCatalog();
      catalog.listAssets.mockResolvedValue([{
        id: 20,
        assetCode: "AST-20",
        assetName: "Device 20",
        assetType: "Router",
        vendorName: "Cisco",
        partNumber: "PN-20",
        serialNumber: "SN-20",
        supportProjectId: project.id,
        status: "Retired",
      }]);
      const service = new TicketCatalogValidationService(catalog);
      await expect(service.validateTriageContext({ supportProjectId: project.id, categoryId: 30, assetId: 20 }))
        .rejects.toThrow("Selected asset is unavailable.");
    });
  });

  describe("TicketSlaTransitionCoordinator journal contract", () => {
    it("creates deterministic operation keys", () => {
      expect(operationKey(3, "Resolve", "corr-1")).toBe("ticket-sla:3:Resolve:corr-1");
    });

    it("rejects malformed or unversioned journal payloads", () => {
      expect(parsePayload("not-json")).toBeUndefined();
      expect(parsePayload(JSON.stringify({ schemaVersion: 2 }))).toBeUndefined();
      expect(parsePayload(JSON.stringify({
        schemaVersion: 1,
        operationType: "Resolve",
        actionCode: "ticket.resolve",
        occurredAt: "2026-08-20T09:00:00.000Z",
        slaEventKey: "ticket-sla:3:Resolve:corr-1",
        changes: { status: "Resolved" },
      }))).toBeDefined();
    });

    it("accepts SharePoint read-back timestamps rounded to whole seconds", () => {
      const ticket = {
        firstResponseAt: new Date("2026-09-17T07:33:02.000Z"),
      } as any;

      expect(ticketAlreadyHasChanges(ticket, {
        firstResponseAt: new Date("2026-09-17T07:33:02.708Z"),
      })).toBe(true);
      expect(ticketAlreadyHasChanges(ticket, {
        firstResponseAt: new Date("2026-09-17T07:33:03.001Z"),
      })).toBe(false);
    });

    it("retries a transient stale assignment read-back before recording a failure", async () => {
      const inputTicket = {
        id: 7,
        ticketCode: "TSS-7",
        subject: "Subject",
        status: "Triage" as const,
        createdAt: new Date("2026-09-17T07:00:00.000Z"),
        version: "1",
      };
      const changes = {
        status: "InProgress",
        assignedTeamId: 12,
        primaryAssigneeId: "agent@ctin.vn",
        version: "2",
      };
      const assignment = { primaryAssigneeId: "agent@ctin.vn", collaboratorIds: [] as string[] };
      const updatedTicket = { ...inputTicket, ...changes };
      const staleReadBack = { ...inputTicket };
      const getById = jest.fn()
        .mockResolvedValueOnce(inputTicket) // before SLA
        .mockResolvedValueOnce(inputTicket) // after participant sync
        .mockResolvedValueOnce(inputTicket) // current before Ticket write
        .mockResolvedValueOnce(staleReadBack) // SharePoint eventual-consistency window
        .mockResolvedValueOnce(updatedTicket); // bounded retry sees the MERGE
      const appendActivity = jest.fn().mockResolvedValue({ id: 91, version: "1", persistenceState: "Pending" });
      const coordinator = new TicketSlaTransitionCoordinator({
        store: {
          getById,
          getActivity: jest.fn().mockResolvedValue({
            newValueJson: JSON.stringify({
              schemaVersion: 1,
              operationType: "AssignAndStart",
              actionCode: "ticket.assign",
              expectedVersion: "1",
              occurredAt: "2026-09-17T07:01:00.000Z",
              slaEventKey: "assignment:7:1",
              changes,
              assignment,
            }),
          }),
          update: jest.fn().mockResolvedValue(updatedTicket),
          synchronizeAssignmentParticipants: jest.fn().mockResolvedValue(undefined),
          updateActivityPersistenceState: jest.fn().mockResolvedValue(undefined),
        } as any,
        sla: {} as any,
        appendActivity,
        canPerform: async () => true,
      });

      const result = await coordinator.execute({
        ticket: inputTicket,
        command: {
          actor: { userId: "agent", email: "agent@ctin.vn", roles: ["Agent"] },
          occurredAt: new Date("2026-09-17T07:01:00.000Z"),
          correlationId: "assignment-readback-retry",
          ticketId: inputTicket.id,
        },
        operationType: "AssignAndStart",
        activityType: "Assign",
        actionCode: "ticket.assign" as any,
        changes,
        targetStatus: "InProgress",
        assignment,
        operationKeyOverride: "assignment:7:1",
      });

      expect(result).toMatchObject({ ok: true, value: updatedTicket });
      expect(appendActivity).toHaveBeenCalledTimes(1);
      expect(getById).toHaveBeenCalledTimes(5);
    });

    it("keeps workflow transitions valid when a Ticket has an explicit NotConfigured SLA snapshot", async () => {
      const update = jest.fn(async () => ({
        id: 3,
        ticketCode: "TKT-3",
        subject: "Subject",
        status: "Resolved" as const,
        customerId: 1,
        projectId: 2,
        severityId: 3,
        createdAt: new Date("2026-08-20T09:00:00.000Z"),
        version: "2",
        slaSnapshot: { state: "NotConfigured" },
      }));
      const signalMilestone = jest.fn();
      const coordinator = new TicketSlaTransitionCoordinator({
        store: {
          getById: jest.fn(async () => ({
            id: 3,
            ticketCode: "TKT-3",
            subject: "Subject",
            status: "InProgress" as const,
            customerId: 1,
            projectId: 2,
            severityId: 3,
            createdAt: new Date("2026-08-20T09:00:00.000Z"),
            version: "1",
            slaSnapshot: { state: "NotConfigured" },
          })),
          update,
        } as any,
        sla: { signalMilestone } as any,
        appendActivity: jest.fn(async () => ({ id: 1, idempotencyKey: "journal-1", persistenceState: "Pending" as const })),
        canPerform: async () => true,
      });

      const result = await coordinator.execute({
        ticket: {
          id: 3,
          ticketCode: "TKT-3",
          subject: "Subject",
          status: "InProgress",
          customerId: 1,
          projectId: 2,
          severityId: 3,
          createdAt: new Date("2026-08-20T09:00:00.000Z"),
          version: "1",
          slaSnapshot: { state: "NotConfigured" },
        },
        command: {
          actor: { userId: "u1", email: "u1@example.com", roles: ["Agent"] },
          occurredAt: new Date("2026-08-20T10:00:00.000Z"),
          correlationId: "corr-not-configured",
          ticketId: 3,
        },
        operationType: "Resolve",
        activityType: "Status",
        actionCode: "ticket.resolve" as any,
        changes: { status: "Resolved", version: "2" },
        targetStatus: "Resolved",
        slaStep: { kind: "milestone", milestone: "Resolved" },
      });

      expect(result.ok).toBe(true);
      expect(signalMilestone).not.toHaveBeenCalled();
      expect(update).toHaveBeenCalled();
    });
  });
});
