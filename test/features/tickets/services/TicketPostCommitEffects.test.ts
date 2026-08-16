import { TicketPostCommitEffects } from "@features/tickets/services/TicketPostCommitEffects";

const ticket = { id: 17, ticketCode: "TSS-17" } as any;
const command = {
  ticketId: 17,
  actor: { userId: "lead", email: "lead@ctin.vn", roles: [] as string[] },
  occurredAt: new Date("2026-08-16T00:00:00.000Z"),
  correlationId: "post-commit-17",
};

describe("TicketPostCommitEffects", () => {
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
