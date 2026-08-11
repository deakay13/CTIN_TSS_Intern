import {
  SlaControlWorkflowService,
  TicketSlaLifecycleService,
  type ISlaCommandActor,
  type IBusinessCalendar,
  type ISlaPolicyAdministrationRecord,
  type ISlaProjectSlaMapping,
} from "@features/supportSla";

const engineer: ISlaCommandActor = { id: "engineer-1", displayName: "Engineer", role: "SupportEngineer" };
const lead: ISlaCommandActor = { id: "lead-1", displayName: "Team Lead", role: "TeamLead" };
const admin: ISlaCommandActor = { id: "admin-1", displayName: "SLA Admin", role: "SlaAdmin" };
const policyV1: ISlaPolicyAdministrationRecord = {
  id: 1,
  code: "SLA-CRIT",
  name: "Critical v1",
  severity: "Critical",
  calendarType: "AlwaysOn",
  responseMinutes: 30,
  resolutionMinutes: 480,
  effectiveFrom: "2026-01-01T00:00:00.000Z",
  priority: 10,
  isDefault: false,
  revisionLabel: "1.0",
  version: 1,
  status: "Published",
};
const policyV2: ISlaPolicyAdministrationRecord = {
  ...policyV1,
  id: 2,
  name: "Critical v2",
  responseMinutes: 20,
  resolutionMinutes: 360,
  effectiveFrom: "2026-07-01T00:00:00.000Z",
  revisionLabel: "2.0",
  version: 2,
};
const mappingV1: ISlaProjectSlaMapping = {
  id: 1,
  projectId: 7,
  severity: "Critical",
  slaDefinitionId: 1,
  priority: 10,
  effectiveFrom: "2026-01-01",
  isDefault: false,
};
const mappingV2: ISlaProjectSlaMapping = {
  ...mappingV1,
  id: 2,
  slaDefinitionId: 2,
  effectiveFrom: "2026-07-01",
};
const openedAt = new Date("2026-07-30T00:00:00.000Z");

const aggregate = () => new TicketSlaLifecycleService().start({
  ticketId: 99,
  ticketCode: "TSS-99",
  projectId: 7,
  severity: "Critical",
  openedAt,
  actor: "System",
  policies: [policyV1],
  mappings: [mappingV1],
});

describe("SlaControlWorkflowService", () => {
  it("lets an engineer request pause only for a canonical status and mandatory reason", () => {
    const service = new SlaControlWorkflowService();
    expect(() => service.requestPause(aggregate(), {
      ticketStatus: "InProgress",
      reason: "Waiting for customer logs",
      actor: engineer,
      occurredAt: new Date("2026-07-30T00:10:00.000Z"),
    })).toThrow("không cho phép gửi yêu cầu");
    expect(() => service.requestPause(aggregate(), {
      ticketStatus: "WaitingCustomer",
      reason: " ",
      actor: engineer,
      occurredAt: new Date("2026-07-30T00:10:00.000Z"),
    })).toThrow("Vui lòng nhập lý do tạm dừng");

    const requested = service.requestPause(aggregate(), {
      ticketStatus: "WaitingCustomer",
      reason: " Waiting for customer logs ",
      actor: engineer,
      occurredAt: new Date("2026-07-30T00:10:00.000Z"),
    });

    expect(requested.snapshot.activePause).toEqual(expect.objectContaining({
      status: "PendingApproval",
      reason: "Waiting for customer logs",
      requestedBy: engineer,
    }));
    expect(requested.events.map((event) => event.type)).toContain("SLA_PAUSE_REQUESTED");
  });

  it("requires a different Team Lead/Admin to approve and records pause audit", () => {
    const service = new SlaControlWorkflowService();
    const requested = service.requestPause(aggregate(), {
      ticketStatus: "WaitingCustomer",
      reason: "Waiting for customer",
      actor: engineer,
      occurredAt: new Date("2026-07-30T00:10:00.000Z"),
    });
    expect(() => service.approvePause(requested, {
      actor: engineer,
      occurredAt: new Date("2026-07-30T00:11:00.000Z"),
    })).toThrow("không có quyền");

    const approved = service.approvePause(requested, {
      actor: lead,
      occurredAt: new Date("2026-07-30T00:12:00.000Z"),
      note: "Approved after checking evidence",
    });

    expect(approved.snapshot.state).toBe("OnTrack");
    expect(approved.snapshot.projection?.pauseReason).toBe("PendingCustomer");
    expect(approved.snapshot.activePause).toEqual(expect.objectContaining({
      status: "Approved",
      decidedBy: lead,
      pausedAt: new Date("2026-07-30T00:12:00.000Z"),
    }));
    expect(approved.events.map((event) => event.type)).toEqual(expect.arrayContaining([
      "SLA_PAUSE_APPROVED",
      "SLA_PAUSED",
    ]));
  });

  it("rejects with a note and preserves the request in history", () => {
    const service = new SlaControlWorkflowService();
    const requested = service.requestPause(aggregate(), {
      ticketStatus: "ApprovedHold",
      reason: "Approved change window",
      actor: engineer,
      occurredAt: new Date("2026-07-30T00:10:00.000Z"),
    });
    expect(() => service.rejectPause(requested, {
      actor: lead,
      occurredAt: new Date("2026-07-30T00:11:00.000Z"),
    })).toThrow("lý do từ chối");

    const rejected = service.rejectPause(requested, {
      actor: lead,
      occurredAt: new Date("2026-07-30T00:11:00.000Z"),
      note: "No approved change record",
    });

    expect(rejected.snapshot.activePause).toBeUndefined();
    expect(rejected.snapshot.pauseHistory).toContainEqual(expect.objectContaining({ status: "Rejected" }));
    expect(rejected.events.map((event) => event.type)).toContain("SLA_PAUSE_REJECTED");
  });

  it("resumes once, compensates every deadline and writes before/after audit", () => {
    const service = new SlaControlWorkflowService();
    const requested = service.requestPause(aggregate(), {
      ticketStatus: "WaitingCustomer",
      reason: "Waiting for customer",
      actor: engineer,
      occurredAt: new Date("2026-07-30T00:10:00.000Z"),
    });
    const approved = service.approvePause(requested, {
      actor: lead,
      occurredAt: new Date("2026-07-30T00:12:00.000Z"),
    });
    expect(() => service.resume(approved, {
      ticketStatus: "WaitingCustomer",
      actor: lead,
      occurredAt: new Date("2026-07-30T00:42:00.000Z"),
    })).toThrow("Đang xử lý");
    const resumed = service.resume(approved, {
      ticketStatus: "InProgress",
      actor: lead,
      occurredAt: new Date("2026-07-30T00:42:00.000Z"),
    });

    expect(resumed.snapshot.activePause).toBeUndefined();
    expect(resumed.snapshot.pauseHistory).toContainEqual(expect.objectContaining({ status: "Resumed" }));
    expect(resumed.snapshot.projection?.clocks.response?.dueAt).toEqual(new Date("2026-07-30T01:00:00.000Z"));
    expect(resumed.snapshot.projection?.clocks.resolution?.dueAt).toEqual(new Date("2026-07-30T08:30:00.000Z"));
    expect(resumed.events.find((event) => event.type === "SLA_RESUMED")?.detail).toContain('"before"');
    expect(() => service.resume(resumed, {
      ticketStatus: "InProgress",
      actor: lead,
      occurredAt: new Date("2026-07-30T00:50:00.000Z"),
    })).toThrow("không có yêu cầu tạm dừng đã được phê duyệt");
  });

  it("freezes remaining time while paused and restores the pre-pause risk state after resume", () => {
    const service = new SlaControlWorkflowService();
    const lifecycle = new TicketSlaLifecycleService();
    const requested = service.requestPause(aggregate(), {
      ticketStatus: "WaitingCustomer",
      reason: "Waiting for customer",
      actor: engineer,
      occurredAt: new Date("2026-07-30T00:21:00.000Z"),
    });
    const approved = service.approvePause(requested, {
      actor: lead,
      occurredAt: new Date("2026-07-30T00:22:00.000Z"),
    });
    const pausedReadModel = lifecycle.toReadModel(approved, new Date("2026-07-30T02:00:00.000Z"));
    const resumed = service.resume(approved, {
      ticketStatus: "InProgress",
      actor: lead,
      occurredAt: new Date("2026-07-30T00:52:00.000Z"),
    });
    const resumedReadModel = lifecycle.toReadModel(resumed, new Date("2026-07-30T00:52:00.000Z"));
    const responded = lifecycle.recordFirstResponse(
      resumed,
      new Date("2026-07-30T01:02:00.000Z"),
      "Engineer",
    );

    expect(pausedReadModel.targets.find((target) => target.target === "response")).toEqual(expect.objectContaining({
      state: "OnTrack",
      remainingMinutes: 8,
    }));
    expect(resumed.snapshot.state).toBe("OnTrack");
    expect(resumedReadModel.targets.find((target) => target.target === "response")).toEqual(expect.objectContaining({
      state: "OnTrack",
      remainingMinutes: 8,
    }));
    expect(responded.snapshot.actuals.responseMinutesActual).toBe(32);
  });

  it("uses pinned business minutes rather than wall time when resuming", () => {
    const service = new SlaControlWorkflowService();
    const calendar = {
      kind: "BusinessHours" as const,
      addWorkingMinutes: (startAt: Date, minutes: number) => new Date(startAt.getTime() + minutes * 60000),
      getWorkingMinutesBetween: () => 20,
    };
    const businessCalendar: IBusinessCalendar = {
      id: 44,
      code: "VN-BH",
      name: "Vietnam business hours",
      timeZone: "Asia/Ho_Chi_Minh",
      workingPeriods: [{ weekday: "Monday", startMinuteOfDay: 480, endMinuteOfDay: 1020 }],
      holidays: [],
      status: "Published",
      isActive: true,
    };
    const businessAggregate = new TicketSlaLifecycleService().start({
      ticketId: 100,
      ticketCode: "TSS-100",
      projectId: 7,
      severity: "Critical",
      openedAt,
      actor: "System",
      policies: [{ ...policyV1, calendarType: "BusinessHours", businessCalendarId: 44 }],
      mappings: [mappingV1],
      projectionCalendar: calendar,
      businessCalendar,
    });
    const requested = service.requestPause(businessAggregate, {
      ticketStatus: "ApprovedHold",
      reason: "Approved maintenance",
      actor: engineer,
      occurredAt: new Date("2026-07-30T00:10:00.000Z"),
    });
    const approved = service.approvePause(requested, {
      actor: lead,
      occurredAt: new Date("2026-07-30T00:12:00.000Z"),
    });
    const resumed = service.resume(approved, {
      ticketStatus: "InProgress",
      actor: lead,
      occurredAt: new Date("2026-07-30T02:12:00.000Z"),
      calendar,
    });

    expect(resumed.snapshot.projection?.clocks.response?.dueAt).toEqual(new Date("2026-07-30T00:50:00.000Z"));
  });

  it("rejects control actions for terminal tickets", () => {
    const service = new SlaControlWorkflowService();
    expect(() => service.requestPause(aggregate(), {
      ticketStatus: "Closed",
      reason: "Invalid",
      actor: engineer,
      occurredAt: new Date("2026-07-30T00:10:00.000Z"),
    })).toThrow("Ticket đã kết thúc");
    const resolved = new TicketSlaLifecycleService().recordResolved(
      aggregate(),
      new Date("2026-07-30T01:00:00.000Z"),
      "Engineer",
    );
    expect(() => service.requestPause(resolved, {
      ticketStatus: "WaitingCustomer",
      reason: "Invalid after resolved",
      actor: engineer,
      occurredAt: new Date("2026-07-30T01:10:00.000Z"),
    })).toThrow("đã được xử lý");
  });

  it("recalculates only for Team Lead/Admin with reason and immutable before/after audit", () => {
    const service = new SlaControlWorkflowService();
    const original = aggregate();
    const input = {
      ticketStatus: "InProgress" as const,
      reason: "Approved policy correction",
      occurredAt: new Date("2026-07-30T01:00:00.000Z"),
      policies: [policyV2],
      mappings: [mappingV2],
    };
    expect(() => service.recalculate(original, { ...input, actor: engineer })).toThrow("không có quyền");
    expect(() => service.recalculate(original, { ...input, actor: lead, reason: " " })).toThrow("Vui lòng nhập lý do tính lại");

    const recalculated = service.recalculate(original, { ...input, actor: admin });

    expect(original.snapshot.projection?.policy.version).toBe(1);
    expect(recalculated.snapshot.projection?.policy.version).toBe(2);
    expect(recalculated.snapshot.projection?.clocks.response?.dueAt).toEqual(new Date("2026-07-30T00:20:00.000Z"));
    expect(recalculated.snapshot.lastRecalculation).toEqual(expect.objectContaining({
      reason: "Approved policy correction",
      beforePolicyRevisionLabel: "1.0",
      beforePolicyVersion: 1,
      afterPolicyRevisionLabel: "2.0",
      afterPolicyVersion: 2,
      actor: admin,
    }));
    expect(recalculated.events.filter((event) => event.type === "SLA_RECALCULATED")).toHaveLength(1);
  });

  it("does not mutate the old snapshot when recalculation validation fails", () => {
    const service = new SlaControlWorkflowService();
    const original = aggregate();

    expect(() => service.recalculate(original, {
      ticketStatus: "InProgress",
      reason: "No actual version change",
      actor: lead,
      occurredAt: new Date("2026-07-30T01:00:00.000Z"),
      policies: [policyV1],
      mappings: [mappingV1],
    })).toThrow("policy hoặc phiên bản khác");
    expect(original.snapshot.projection?.policy.version).toBe(1);
    expect(original.events.map((event) => event.type)).toEqual(["SLA_STARTED"]);
  });
});
