import SharePointSlaAdministrationDataSource, {
  type ISharePointSlaAdministrationRepositories,
} from "@features/supportSla/integration/SharePointSlaAdministrationDataSource";

describe("SharePointSlaAdministrationDataSource contract", () => {
  it("coordinates repository ports without exposing SharePoint to the ViewModel", async () => {
    const fixture = {
      policies: [{ id: 1, code: "SLA-CRIT", name: "Critical", severity: "Critical", calendarType: "AlwaysOn", responseMinutes: 30, resolutionMinutes: 480, effectiveFrom: "2026-01-01T00:00:00.000Z", priority: 10, isDefault: false, revisionLabel: "1.0", version: 1, etag: '"1"', status: "Published" }],
      warnings: [], calendars: [{ id: 1, code: "VN-BUSINESS", name: "Business", timeZone: "Asia/Ho_Chi_Minh", workingPeriods: [], holidays: [], isActive: true }], mappings: [{
        id: 5,
        projectId: 8,
        projectCode: "PRJ-08",
        severityId: 3,
        severity: "Critical",
        slaDefinitionId: 1,
        priority: 10,
        effectiveFrom: "2026-01-01",
      }], ticketSla: {
        snapshot: {
          ticketId: 1,
          ticketCode: "TSS-1",
          projectId: 1,
          severity: "Critical",
          state: "NotConfigured",
          actuals: {},
          pauseHistory: [],
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
          updatedAt: new Date("2026-01-01T00:00:00.000Z"),
        },
        events: [],
      }, calendarExceptions: [], notificationLogs: [],
    } as any;
    const repositories: ISharePointSlaAdministrationRepositories = {
      policies: {
        getAll: jest.fn().mockResolvedValue(fixture.policies),
        getById: jest.fn(async (id) =>
          fixture.policies.find((item: any) => item.id === id)),
        getVersionsByCode: jest.fn().mockResolvedValue(fixture.policies),
        existsByCode: jest.fn().mockResolvedValue(false),
        publish: jest.fn(async (policy) => ({
          ...policy,
          id: 99,
          revisionLabel: "1.0",
          version: 1,
          etag: '"1"',
        })),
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
      calendarExceptions: {
        getAll: jest.fn().mockResolvedValue(fixture.calendarExceptions),
        save: jest.fn(async (exception) => ({ ...exception, id: 96 })),
      },
      mappings: {
        getAll: jest.fn().mockResolvedValue(fixture.mappings),
        getProjectOptions: jest.fn().mockResolvedValue([{
          id: 8,
          code: "PRJ-08",
          name: "Project 8",
          serviceStartDate: "2026-01-01",
          serviceEndDate: "2026-12-31",
        }]),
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
          targets: { TeamLead: ["lead@example.test"] },
        }),
      },
      notifications: {
        appendIfAbsent: jest.fn(async (record) => ({
          record: { ...record, id: 95 },
          created: true,
        })),
        getAll: jest.fn().mockResolvedValue(fixture.notificationLogs),
        getDue: jest.fn().mockResolvedValue([]),
        getByIds: jest.fn().mockResolvedValue([]),
        claim: jest.fn().mockResolvedValue(undefined),
        save: jest.fn(async (record) => record),
      },
      policyHistory: {
        getPolicyHistory: jest.fn().mockResolvedValue([{
          versionLabel: "1.0",
          created: new Date("2026-01-01T00:00:00.000Z"),
          createdByName: "SLA Admin",
          createdByEmail: "admin@example.test",
          fields: { SlaCode: "SLA-CRIT" },
          changes: [],
        }]),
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
    const history = await source.loadPolicyHistory(1);
    const synchronized = await source.synchronizeProjectMappings([5]);

    expect(loaded.policies).toEqual(fixture.policies);
    expect(loaded.calendars).toEqual(fixture.calendars);
    expect(loaded.calendarExceptions).toEqual(fixture.calendarExceptions);
    expect(loaded.notificationLogs).toEqual(fixture.notificationLogs);
    expect(published.id).toBe(99);
    expect(commanded).toEqual(expect.objectContaining({
      code: "sla-new",
      revisionLabel: "1.0",
      version: 1,
      id: 99,
    }));
    expect(history[0].versionLabel).toBe("1.0");
    expect(synchronized).toEqual(expect.objectContaining({
      total: 1,
      updated: 0,
      failed: 0,
    }));
    expect(synchronized.mappings[0].effectiveTo).toBeUndefined();
    expect(repositories.policies.getAll).toHaveBeenCalledTimes(2);
    expect(repositories.ticketWorkspace.load).toHaveBeenCalledTimes(1);
    expect(repositories.notifications.getAll).toHaveBeenCalledTimes(1);

    const sharePointError = new Error(
      'Không thể tải dữ liệu danh sách. Mã lỗi 400. {"error":{"message":"The field or property \'PolicyRevisionLabel\' does not exist."}}',
    );
    (repositories.ticketWorkspace.load as jest.Mock).mockRejectedValueOnce(
      sharePointError,
    );
    const consoleError = jest.spyOn(console, "error")
      .mockImplementation(() => undefined);

    await expect(source.load()).rejects.toBe(sharePointError);

    expect(consoleError).toHaveBeenCalledWith(
      "[SLA_ADMIN_LOAD_FAILED]",
      expect.any(String),
    );
    const log = JSON.parse(consoleError.mock.calls[0][1] as string);
    expect(log).toEqual(expect.objectContaining({
      operation: "SLA_ADMIN_LOAD",
      source: "ticketWorkspace",
      httpStatus: 400,
      sharePointResponse: {
        error: {
          message: "The field or property 'PolicyRevisionLabel' does not exist.",
        },
      },
    }));
  });
});
