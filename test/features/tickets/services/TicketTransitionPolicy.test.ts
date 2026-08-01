import {
  canTransitionTktStatus,
  evaluateTktTransition,
} from "@features/tickets";

describe("TicketTransitionPolicy", () => {
  it("requires a waiting reason", () => {
    expect(evaluateTktTransition({ current: "InProgress", target: "Waiting" }).allowed).toBe(false);
    expect(evaluateTktTransition({ current: "InProgress", target: "Waiting", waitingReason: "InternalBlocker" }).allowed).toBe(true);
  });

  it("requires assignment before work", () => {
    expect(evaluateTktTransition({ current: "Assigned", target: "InProgress" }).allowed).toBe(false);
    expect(evaluateTktTransition({ current: "Assigned", target: "InProgress", hasAssignedTeam: true, hasPrimaryAssignee: true }).allowed).toBe(true);
  });

  it("supports approval and reopen paths", () => {
    expect(canTransitionTktStatus("Resolved", "PendingApproval")).toBe(true);
    expect(canTransitionTktStatus("PendingApproval", "Closed")).toBe(true);
    expect(canTransitionTktStatus("Closed", "InProgress")).toBe(true);
  });
});

