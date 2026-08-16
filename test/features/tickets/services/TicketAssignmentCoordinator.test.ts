import { TicketAssignmentCoordinator } from "@features/tickets/services/TicketAssignmentCoordinator";
import { TicketPostCommitEffects } from "@features/tickets/services/TicketPostCommitEffects";

const actor = { userId: "lead", email: "lead@ctin.vn", roles: [] as string[] };
const command = { ticketId: 1, teamId: 3, assigneeId: "engineer@ctin.vn", collaboratorIds: ["collaborator@ctin.vn"], actor, occurredAt: new Date("2026-08-16T00:00:00.000Z"), correlationId: "assign-1", expectedVersion: "2" };
const ticket = { id: 1, ticketCode: "TSS-1", version: "2", status: "Triage" } as any;

describe("TicketAssignmentCoordinator", () => {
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
});
