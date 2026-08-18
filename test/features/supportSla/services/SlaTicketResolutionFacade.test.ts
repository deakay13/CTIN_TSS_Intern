import type { IBusinessCalendarRepository } from "@features/supportSla/models/IBusinessCalendar";
import type { ISlaPolicyAdministrationRecord } from "@features/supportSla/models/ISlaPolicyAdministration";
import SlaTicketResolutionFacade from "@features/supportSla/services/SlaTicketResolutionFacade";

const policy = (overrides: Partial<ISlaPolicyAdministrationRecord> = {}): ISlaPolicyAdministrationRecord => ({
  id: 7,
  code: "SLA-07",
  name: "SLA-07",
  severityId: 4,
  severity: "Critical",
  calendarType: "AlwaysOn",
  responseMinutes: 30,
  resolutionMinutes: 480,
  effectiveFrom: "2026-01-01T00:00:00.000Z",
  priority: 100,
  isDefault: false,
  revisionLabel: "1.0",
  version: 1,
  status: "Published",
  ...overrides,
});

const source = (mappings: readonly unknown[]) => ({
  getPolicies: async () => [policy()],
  getMappings: async () => mappings as never,
  getProjectDefaultPolicyId: async () => 7,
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
});