import {
  SharePointSlaAdministrationDataSource,
  type ISharePointSlaAdministrationRepositories,
} from "@features/supportSla";
import { MockSlaAdministrationDataSource } from "@features/supportMock";

describe("SharePointSlaAdministrationDataSource contract", () => {
  it("coordinates repository ports without exposing SharePoint to the ViewModel", async () => {
    const fixture = await new MockSlaAdministrationDataSource().load();
    const repositories: ISharePointSlaAdministrationRepositories = {
      policies: {
        getAll: jest.fn().mockResolvedValue(fixture.policies),
        getById: jest.fn(async (id) =>
          fixture.policies.find((item) => item.id === id)),
        getVersionsByCode: jest.fn().mockResolvedValue(fixture.policies),
        getLatestVersionByCode: jest.fn().mockResolvedValue(
          fixture.policies[0],
        ),
        existsByCode: jest.fn().mockResolvedValue(false),
        existsByVersionKey: jest.fn().mockResolvedValue(false),
        publish: jest.fn(async (policy) => ({ ...policy, id: 99 })),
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
