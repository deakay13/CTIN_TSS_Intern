import type { IBusinessCalendarRepository } from "@features/supportSla/models/IBusinessCalendar";
import type { ISlaPolicyAdministrationRecord } from "@features/supportSla/models/ISlaPolicyAdministration";
import TicketSlaLifecycleService from "@features/supportSla/services/TicketSlaLifecycleService";
import SlaTicketResolutionFacade from "@features/supportSla/services/SlaTicketResolutionFacade";

const policy = (overrides: Partial<ISlaPolicyAdministrationRecord> = {}): ISlaPolicyAdministrationRecord => ({
  id: 7,
  code: "SLA-07",
  name: "SLA-07",
  calendarType: "AlwaysOn",
  responseMinutes: 30,
  resolutionMinutes: 480,
  effectiveFrom: "2026-01-01T00:00:00.000Z",
  revisionLabel: "1.0",
  version: 1,
  status: "Published",
  ...overrides,
});

const source = (mappings: readonly unknown[]) => ({
  getPolicies: async () => [policy()],
  getMappings: async () => mappings as never,
  calendars: { getById: async (_id: number): Promise<undefined> => undefined } as unknown as IBusinessCalendarRepository,
});

describe("SlaTicketResolutionFacade", () => {
  it("takes Severity from the Project SLA mapping, not the Definition", async () => {
    const facade = new SlaTicketResolutionFacade({} as never, source([{
      id: 5, projectId: 44, severityId: 3, severity: "Medium", slaDefinitionId: 7, effectiveFrom: "2026-01-01",
    }]));

    const prepared = await facade.validateConfiguration({
      ticketId: 1,
      ticketCode: "TKT-1",
      projectId: 44,
      severityId: 3,
      openedAt: new Date("2026-08-07T08:00:00Z"),
      actor: "tester@ctin.vn",
    });

    expect(prepared.severity).toBe("Medium");
  });

  it("rejects a project and severity with no effective mapping", async () => {
    const facade = new SlaTicketResolutionFacade({} as never, source([]));

    await expect(facade.validateConfiguration({
      ticketId: 1,
      ticketCode: "TKT-1",
      projectId: 44,
      severityId: 3,
      openedAt: new Date("2026-08-07T08:00:00Z"),
      actor: "tester@ctin.vn",
    })).rejects.toThrow("No Published SLA Definition maps Project #44 and Severity #3");
  });

  it("uses the MDM project default only when its SeverityId matches", async () => {
    const defaultPolicy = policy({ id: 17, code: "SLA-DEFAULT", severity: "Medium", severityId: 3 });
    const facade = new SlaTicketResolutionFacade({} as never, {
      getPolicies: async () => [defaultPolicy],
      getMappings: async () => [],
      getProjectDefaultSlaDefinitionId: async () => 17,
      calendars: { getById: async (_id: number): Promise<undefined> => undefined } as unknown as IBusinessCalendarRepository,
    });

    const prepared = await facade.validateConfiguration({
      ticketId: 1,
      ticketCode: "TKT-DEFAULT",
      projectId: 44,
      severityId: 3,
      openedAt: new Date("2026-08-07T08:00:00Z"),
      actor: "tester@ctin.vn",
    });

    expect(prepared.severity).toBe("Medium");
    expect(prepared.mappings).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 0, projectId: 44, severityId: 3, slaDefinitionId: 17 }),
    ]));
  });

  it("does not use a project default for a different SeverityId", async () => {
    const facade = new SlaTicketResolutionFacade({} as never, {
      getPolicies: async () => [policy({ id: 17, severity: "Medium", severityId: 2 })],
      getMappings: async () => [],
      getProjectDefaultSlaDefinitionId: async () => 17,
      calendars: { getById: async (_id: number): Promise<undefined> => undefined } as unknown as IBusinessCalendarRepository,
    });

    await expect(facade.validateConfiguration({
      ticketId: 1,
      ticketCode: "TKT-DEFAULT-MISMATCH",
      projectId: 44,
      severityId: 3,
      openedAt: new Date("2026-08-07T08:00:00Z"),
      actor: "tester@ctin.vn",
    })).rejects.toThrow("No Published SLA Definition maps Project #44 and Severity #3");
  });

  it("falls back to the active Out of scope policy when Project mapping and default are unavailable", async () => {
    const outOfScopePolicy = policy({
      id: 99,
      code: "Out of scope",
      name: "Out of scope",
      severity: "HTKT",
      severityId: 18,
    });
    const facade = new SlaTicketResolutionFacade({} as never, {
      getPolicies: async () => [outOfScopePolicy],
      getMappings: async () => [],
      getProjectDefaultSlaDefinitionId: async () => undefined,
      calendars: { getById: async (_id: number): Promise<undefined> => undefined } as unknown as IBusinessCalendarRepository,
    });

    const prepared = await facade.validateConfiguration({
      ticketId: 1,
      ticketCode: "TKT-OOS-FALLBACK",
      projectId: 44,
      severityId: 3,
      openedAt: new Date("2026-08-07T08:00:00Z"),
      actor: "tester@ctin.vn",
    });

    expect(prepared.severity).toBe("HTKT");
    expect(prepared.mappings).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 0, projectId: 44, severityId: 18, slaDefinitionId: 99 }),
    ]));
    expect(new TicketSlaLifecycleService().start(prepared).snapshot.policyCode).toBe("Out of scope");
  });

  it("skips the Project default when its mapping is expired and falls back to Out of scope", async () => {
    const defaultPolicy = policy({ id: 17, code: "SLA-DEFAULT", severity: "Medium", severityId: 3 });
    const outOfScopePolicy = policy({
      id: 99,
      code: "Out of scope",
      name: "Out of scope",
      severity: "HTKT",
      severityId: 18,
    });
    const facade = new SlaTicketResolutionFacade({} as never, {
      getPolicies: async () => [defaultPolicy, outOfScopePolicy],
      getMappings: async () => [{
        id: 5,
        projectId: 44,
        severityId: 3,
        severity: "Medium",
        slaDefinitionId: 7,
        priority: 1,
        effectiveFrom: "2026-01-01",
        effectiveTo: "2026-08-01",
      }],
      getProjectDefaultSlaDefinitionId: async () => 17,
      calendars: { getById: async (_id: number): Promise<undefined> => undefined } as unknown as IBusinessCalendarRepository,
    });

    const prepared = await facade.validateConfiguration({
      ticketId: 1,
      ticketCode: "TKT-EXPIRED-MAPPING",
      projectId: 44,
      severityId: 3,
      openedAt: new Date("2026-08-07T08:00:00Z"),
      actor: "tester@ctin.vn",
    });

    expect(prepared.severity).toBe("HTKT");
    expect(prepared.mappings).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 0, projectId: 44, severityId: 18, slaDefinitionId: 99 }),
    ]));
    expect(prepared.mappings).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ projectId: 44, slaDefinitionId: 7 }),
    ]));
  });

  it("uses the Out of scope policy severity after the project service period expires", async () => {
    const outOfScopePolicy = policy({
      id: 99,
      code: "Out of scope",
      name: "Out of scope",
      severity: "HTKT",
      severityId: 18,
    });
    const facade = new SlaTicketResolutionFacade({} as never, {
      getPolicies: async () => [policy(), outOfScopePolicy],
      getMappings: async () => [{
        id: 5,
        projectId: 44,
        severityId: 3,
        severity: "Medium",
        slaDefinitionId: 7,
        priority: 1,
        effectiveFrom: "2026-01-01",
      }],
      getProjectServicePeriod: async () => ({ serviceEndDate: "2026-08-24" }),
      calendars: { getById: async (_id: number): Promise<undefined> => undefined } as unknown as IBusinessCalendarRepository,
    });

    const prepared = await facade.validateConfiguration({
      ticketId: 1,
      ticketCode: "TKT-EXPIRED",
      projectId: 44,
      // The caller may still hold the old severity while the form is loading;
      // the expired-project fallback must resolve the policy-owned severity.
      severityId: 3,
      openedAt: new Date("2026-08-27T08:00:00.000Z"),
      actor: "tester@ctin.vn",
    });

    expect(prepared.severity).toBe("HTKT");
    expect(prepared.mappings).toEqual(expect.arrayContaining([
      expect.objectContaining({
        id: 0,
        projectId: 44,
        severityId: 18,
        slaDefinitionId: 99,
      }),
    ]));

    const started = new TicketSlaLifecycleService().start(prepared);
    expect(started.snapshot.policyCode).toBe("Out of scope");
  });

  it("does not switch to Out of scope before the contract end date", async () => {
    const outOfScopePolicy = policy({
      id: 99,
      code: "OUT_OF_SCOPE",
      name: "OUT_OF_SCOPE",
      severity: "HTKT",
      severityId: 18,
    });
    const facade = new SlaTicketResolutionFacade({} as never, {
      getPolicies: async () => [policy(), outOfScopePolicy],
      getMappings: async () => [{
        id: 5,
        projectId: 44,
        severityId: 3,
        severity: "Medium",
        slaDefinitionId: 7,
        priority: 1,
        effectiveFrom: "2026-01-01",
      }],
      getProjectServicePeriod: async () => ({ serviceEndDate: "2026-08-29" }),
      calendars: { getById: async (_id: number): Promise<undefined> => undefined } as unknown as IBusinessCalendarRepository,
    });

    const prepared = await facade.validateConfiguration({
      ticketId: 1,
      ticketCode: "TKT-ACTIVE",
      projectId: 44,
      severityId: 3,
      openedAt: new Date("2026-08-27T08:00:00.000Z"),
      actor: "tester@ctin.vn",
    });

    expect(prepared.severity).toBe("Medium");
  });
});
