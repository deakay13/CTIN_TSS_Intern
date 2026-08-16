import { formatSlaConfigurationIssue, getTicketActionAvailability, getTicketActionCatalogMode, hasTicketActionCapability } from "@features/tickets/components/TicketActionPanel/ticketActionPanelPolicy";

describe("ticketActionPanelPolicy", () => {
  it("keeps status action restricted to InProgress and canWait", () => {
    expect(hasTicketActionCapability("status", { status: "InProgress" } as any, { canWait: true })).toBe(true);
    expect(hasTicketActionCapability("status", { status: "Waiting" } as any, { canWait: true })).toBe(false);
  });

  it("maps only triage and assignment to catalog modes", () => {
    expect(getTicketActionCatalogMode("triage")).toBe("triage");
    expect(getTicketActionCatalogMode("assign")).toBe("assignment");
    expect(getTicketActionCatalogMode("worklog")).toBe("idle");
  });

  it("uses the safe SLA configuration fallback message", () => {
    expect(formatSlaConfigurationIssue("MissingCalendar")).toContain("lịch làm việc");
    expect(formatSlaConfigurationIssue("unknown")).toContain("chưa có cấu hình SLA");
  });

  it("derives action availability without workflow side effects", () => {
    const availability = getTicketActionAvailability({
      ticket: { status: "InProgress", assigneeEmail: "engineer@ctin.vn" } as any,
      capabilities: { canResolve: true, canWorklog: true, canMilestone: true },
      hasTriageHandler: false, hasAssignmentHandler: false, hasResolveHandler: true,
      hasCloseHandler: false, hasWorklogHandler: true, hasResolutionContentHandler: false,
      hasMilestoneHandler: true,
    });
    expect(availability).toMatchObject({ isAssigned: true, canResolve: true, canWorklog: true, canMilestone: true, canClose: false });
  });
});
