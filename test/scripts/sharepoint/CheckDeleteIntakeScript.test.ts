const script = require("../../../scripts/sharepoint/check-delete-intake-console.js");

const intake = (overrides: Record<string, unknown> = {}) => ({
  Id: 197,
  IntakeCode: "INT-2026-197",
  SourceMessageId: "<message-cd698c6842@example.com>",
  Status: "Confirmed",
  ConfirmedTicketIdId: null,
  MatchedTicketIdId: null,
  ...overrides,
});

const createClient = (overrides: Record<string, unknown> = {}) => ({
  findIntakesByCodes: jest.fn().mockResolvedValue([intake()]),
  discoverIntakeLookups: jest.fn().mockResolvedValue([]),
  findIdsByLookup: jest.fn().mockResolvedValue([]),
  recycleItem: jest.fn().mockResolvedValue(undefined),
  clearLookup: jest.fn().mockResolvedValue(undefined),
  ...overrides,
});

describe("check-delete-intake SharePoint console script", () => {
  it("hard-codes the ho-tro-ky-thuat site", () => {
    expect(script.SITE_URL).toBe("https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat");
    expect(script.createBrowserClient({ siteUrl: "https://example.test" }).siteUrl)
      .toBe(script.SITE_URL);
  });

  it("keeps dry-run read-only and reports child rows", async () => {
    const client = createClient({
      findIdsByLookup: jest.fn()
        .mockResolvedValueOnce([501, 502])
        .mockResolvedValueOnce([601])
        .mockResolvedValueOnce([651])
        .mockResolvedValueOnce([701]),
    });

    const result = await script.checkDeleteIntakes({
      intakeCodes: ["INT-2026-197"],
      client,
    });

    expect(result.applied).toBe(false);
    expect(result.plan[0]).toMatchObject({
      intakeId: 197,
      messageIds: [501, 502],
      notificationLogIds: [601],
      integrationLogIds: [651],
      duplicateReferenceIds: [701],
    });
    expect(client.recycleItem).not.toHaveBeenCalled();
    expect(client.clearLookup).not.toHaveBeenCalled();
  });

  it("requires the exact confirmation before recycling", async () => {
    const client = createClient();

    await expect(script.checkDeleteIntakes({
      intakeCodes: ["INT-2026-197"],
      apply: true,
      confirm: "WRONG",
      client,
    })).rejects.toThrow("RECYCLE_TSS_INTAKES");

    expect(client.recycleItem).not.toHaveBeenCalled();
  });

  it("blocks deletion when the intake links to a ticket", async () => {
    const client = createClient({
      findIntakesByCodes: jest.fn().mockResolvedValue([
        intake({ ConfirmedTicketIdId: 99 }),
      ]),
    });

    await expect(script.checkDeleteIntakes({
      intakeCodes: ["INT-2026-197"],
      apply: true,
      confirm: script.APPLY_CONFIRMATION,
      client,
    })).rejects.toThrow("Ticket");

    expect(client.recycleItem).not.toHaveBeenCalled();
  });

  it("validates expected SourceMessageId before recycling", async () => {
    const client = createClient();

    await expect(script.checkDeleteIntakes({
      intakeCodes: ["INT-2026-197"],
      expectedSourceMessageIds: { "INT-2026-197": "different-message" },
      apply: true,
      confirm: script.APPLY_CONFIRMATION,
      client,
    })).rejects.toThrow("SourceMessageId");

    expect(client.recycleItem).not.toHaveBeenCalled();
  });

  it("accepts Outlook SourceMessageId stored with literal backslash escapes", async () => {
    const client = createClient({
      findIntakesByCodes: jest.fn().mockResolvedValue([
        intake({
          SourceMessageId: "\\<tyzpr06mb7117cdd028077aa814dcd698c6842\\@tyzpr06mb7117.apcprd06.prod.outlook.com\\>",
        }),
      ]),
    });

    await expect(script.checkDeleteIntakes({
      intakeCodes: ["INT-2026-197"],
      expectedSourceMessageIds: { "INT-2026-197": "cd698c6842" },
      client,
    })).resolves.toMatchObject({ applied: false });
  });

  it("clears duplicate references and recycles children before the parent", async () => {
    const operations: string[] = [];
    const client = createClient({
      findIdsByLookup: jest.fn()
        .mockResolvedValueOnce([501])
        .mockResolvedValueOnce([601])
        .mockResolvedValueOnce([651])
        .mockResolvedValueOnce([701]),
      clearLookup: jest.fn().mockImplementation(async (_list: string, id: number) => {
        operations.push(`clear:${id}`);
      }),
      recycleItem: jest.fn().mockImplementation(async (list: string, id: number) => {
        operations.push(`recycle:${list}:${id}`);
      }),
    });

    const result = await script.checkDeleteIntakes({
      intakeCodes: ["INT-2026-197"],
      apply: true,
      confirm: script.APPLY_CONFIRMATION,
      client,
    });

    expect(result.applied).toBe(true);
    expect(operations).toEqual([
      "recycle:TSS_IntakeMessages:501",
      "recycle:TSS_NotificationLogs:601",
      "recycle:TSS_IntegrationLogs:651",
      "clear:701",
      "recycle:TSS_IntakeRequests:197",
    ]);
  });

  it("reports dynamically discovered unknown lookup references in dry-run", async () => {
    const client = createClient({
      discoverIntakeLookups: jest.fn().mockResolvedValue([
        { list: "TSS_CustomIntakeAudit", field: "SourceIntakeId", label: "Intake nguồn" },
      ]),
      findIdsByLookup: jest.fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([801, 802]),
    });

    const result = await script.checkDeleteIntakes({
      intakeCodes: ["INT-2026-197"],
      client,
    });

    expect(result.plan[0].unknownReferences).toEqual([
      {
        list: "TSS_CustomIntakeAudit",
        field: "SourceIntakeId",
        label: "Intake nguồn",
        itemIds: [801, 802],
      },
    ]);
    expect(client.recycleItem).not.toHaveBeenCalled();
  });

  it("blocks apply when a dynamically discovered unknown lookup still references the intake", async () => {
    const client = createClient({
      discoverIntakeLookups: jest.fn().mockResolvedValue([
        { list: "TSS_CustomIntakeAudit", field: "SourceIntakeId", label: "Intake nguồn" },
      ]),
      findIdsByLookup: jest.fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([801]),
    });

    await expect(script.checkDeleteIntakes({
      intakeCodes: ["INT-2026-197"],
      apply: true,
      confirm: script.APPLY_CONFIRMATION,
      client,
    })).rejects.toThrow("TSS_CustomIntakeAudit.SourceIntakeId");

    expect(client.recycleItem).not.toHaveBeenCalled();
    expect(client.clearLookup).not.toHaveBeenCalled();
  });

  it("audits references by numeric Intake ID after the parent was recycled", async () => {
    const client = createClient({
      discoverIntakeLookups: jest.fn().mockResolvedValue([
        { list: "TSS_IntakeMessages", field: "IntakeId", label: "IntakeId" },
        { list: "TSS_IntegrationLogs", field: "IntakeId", label: "IntakeId" },
      ]),
      findIdsByLookup: jest.fn()
        .mockResolvedValueOnce([16])
        .mockResolvedValueOnce([901]),
    });

    const result = await script.checkIntakeReferences({ intakeIds: [197], client });

    expect(result).toMatchObject({
      applied: false,
      plan: [{
        intakeId: 197,
        references: [
          { list: "TSS_IntakeMessages", field: "IntakeId", itemIds: [16] },
          { list: "TSS_IntegrationLogs", field: "IntakeId", itemIds: [901] },
        ],
      }],
    });
    expect(client.recycleItem).not.toHaveBeenCalled();
  });

  it("cleans known references by Intake ID but blocks unknown reference types", async () => {
    const knownClient = createClient({
      discoverIntakeLookups: jest.fn().mockResolvedValue([
        { list: "TSS_IntakeMessages", field: "IntakeId", label: "IntakeId" },
        { list: "TSS_IntakeRequests", field: "DuplicateOfIntake", label: "Yêu cầu gốc" },
      ]),
      findIdsByLookup: jest.fn()
        .mockResolvedValueOnce([16])
        .mockResolvedValueOnce([701]),
    });

    await expect(script.checkIntakeReferences({
      intakeIds: [197],
      apply: true,
      confirm: script.REFERENCE_CLEANUP_CONFIRMATION,
      client: knownClient,
    })).resolves.toMatchObject({ applied: true });
    expect(knownClient.recycleItem).toHaveBeenCalledWith("TSS_IntakeMessages", 16);
    expect(knownClient.clearLookup).toHaveBeenCalledWith("TSS_IntakeRequests", 701, "DuplicateOfIntake");

    const unknownClient = createClient({
      discoverIntakeLookups: jest.fn().mockResolvedValue([
        { list: "TSS_CustomIntakeAudit", field: "SourceIntakeId", label: "Intake nguồn" },
      ]),
      findIdsByLookup: jest.fn().mockResolvedValue([801]),
    });
    await expect(script.checkIntakeReferences({
      intakeIds: [197],
      apply: true,
      confirm: script.REFERENCE_CLEANUP_CONFIRMATION,
      client: unknownClient,
    })).rejects.toThrow("TSS_CustomIntakeAudit.SourceIntakeId");
    expect(unknownClient.recycleItem).not.toHaveBeenCalled();
  });
});
