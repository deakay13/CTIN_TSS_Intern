import SharePointSlaAdministrationDataSource, {
  type ISharePointSlaAdministrationRepositories,
} from "@features/supportSla/integration/SharePointSlaAdministrationDataSource";

describe("SharePointSlaAdministrationDataSource contract", () => {
  it("coordinates repository ports without exposing SharePoint to the ViewModel", async () => {
    const fixture = {
      policies: [{ id: 1, code: "SLA-CRIT", name: "Critical", severity: "Critical", calendarType: "AlwaysOn", responseMinutes: 30, resolutionMinutes: 480, effectiveFrom: "2026-01-01", priority: 10, isDefault: false, version: 1, status: "Published" }],
      warnings: [], calendars: [{ id: 1, code: "VN-BUSINESS", name: "Business", timeZone: "Asia/Ho_Chi_Minh", workingPeriods: [], holidays: [], isActive: true }], mappings: [], ticketSla: undefined, notificationLogs: [],
    } as any;
    const repositories: ISharePointSlaAdministrationRepositories = {
      policies: {
        getAll: jest.fn().mockResolvedValue(fixture.policies),
        getById: jest.fn(async (id) =>
          fixture.policies.find((item: any) => item.id === id)),
        getVersionsByCode: jest.fn().mockResolvedValue(fixture.policies),
        getLatestVersionByCode: jest.fn().mockResolvedValue(
          fixture.policies[0],
        ),
        existsByCode: jest.fn().mockResolvedValue(false),
        existsByVersionKey: jest.fn().mockResolvedValue(false),
        publish: jest.fn(async (policy) => ({ ...policy, id: 99 })),
        updateDraft: jest.fn(async (policy) => policy),
        archive: jest.fn().mockResolvedValue(undefined),
      },
      warnings: {
        getAll: jest.fn().mockResolvedValue(fixture.warnings),
        save: jest.fn(async (warning) => ({ ...warning, id: 98 })),
      },
      calendars: {
        getAll: jest.fn().mockResolvedValue(fixture.calendars),
        getById: jest.fn().mockResolvedValue(fixture.calendars[0]),
        save: jest.fn(async (calendar) => ({ ...calendar, id: 97 })),
      },
      mappings: {
        getAll: jest.fn().mockResolvedValue(fixture.mappings),
        save: jest.fn(async (mapping) => ({ ...mapping, id: 96 })),
      },
      ticketWorkspace: {
        load: jest.fn().mockResolvedValue(fixture.ticketSla),
        save: jest.fn(async (aggregate) => aggregate),
        getRecalculationCatalog: jest.fn().mockResolvedValue({
          policies: fixture.policies,
          mappings: fixture.mappings,
        }),
        getNotificationRecipients: jest.fn().mockResolvedValue({
          teamLead: "lead@example.test",
        }),
      },
      notifications: {
        appendIfAbsent: jest.fn(async (record) => ({
          record: { ...record, id: 95 },
          created: true,
        })),
        getAll: jest.fn().mockResolvedValue(fixture.notificationLogs),
        getDue: jest.fn().mockResolvedValue([]),
        save: jest.fn(async (record) => record),
      },
    };
    const source = new SharePointSlaAdministrationDataSource(repositories);

    const loaded = await source.load();
    const published = await source.publishPolicy(fixture.policies[0]);
    const commanded = await source.publishPolicyCommand({
      intent: "CreateNewCode",
      draft: {
        ...fixture.policies[0],
        code: " sla-new ",
        name: "New policy",
      },
    });

    expect(loaded).toEqual(fixture);
    expect(published.id).toBe(99);
    expect(commanded).toEqual(expect.objectContaining({
      code: "SLA-NEW",
      version: 1,
      id: 99,
    }));
    expect(repositories.policies.getAll).toHaveBeenCalledTimes(1);
    expect(repositories.ticketWorkspace.load).toHaveBeenCalledTimes(1);
    expect(repositories.notifications.getAll).toHaveBeenCalledTimes(1);
  });
});
