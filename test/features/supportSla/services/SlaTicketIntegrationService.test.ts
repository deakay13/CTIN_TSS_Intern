import type {
  ISlaPolicyAdministrationRecord,
  ISlaProjectSlaMapping,
  ITicketSlaEventRepository,
  ITicketSlaRepository,
} from "@features/supportSla";
import SlaTicketIntegrationService from "@features/supportSla/services/SlaTicketIntegrationService";

const policy: ISlaPolicyAdministrationRecord = {
  id: 10,
  code: "SLA-CRIT",
  name: "Critical",
  severityId: 99,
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

const mapping: ISlaProjectSlaMapping = {
  id: 20,
  projectId: 7,
  severity: "Critical",
  slaDefinitionId: policy.id,
  priority: 10,
  effectiveFrom: "2026-01-01",
  isDefault: false,
};

describe("SlaTicketIntegrationService", () => {
  it("rejects an unconfigured SLA before persisting a Ticket SLA or event", async () => {
    const save = jest.fn(async (snapshot) => ({ ...snapshot, id: 1 }));
    const append = jest.fn(async (event) => event);
    const snapshots: ITicketSlaRepository = {
      getByTicketId: async () => undefined,
      save,
    };
    const events: ITicketSlaEventRepository = {
      getByTicketSlaId: async () => [],
      append,
    };
    const integration = new SlaTicketIntegrationService(snapshots, events);

    await expect(integration.start({
      ticketId: 100,
      ticketCode: "TKT-100",
      projectId: 8,
      severity: "Critical",
      openedAt: new Date("2026-08-07T08:00:00.000Z"),
      actor: "tester@ctin.vn",
      policies: [policy],
      mappings: [mapping],
    })).rejects.toThrow("No Published SLA Definition maps Project #8");

    expect(save).not.toHaveBeenCalled();
    expect(append).not.toHaveBeenCalled();
  });
});
