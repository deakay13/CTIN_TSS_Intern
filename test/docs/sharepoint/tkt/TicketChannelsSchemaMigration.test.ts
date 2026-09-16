import * as path from "path";

describe("ticket channel schema migration", () => {
  const scriptPath = path.resolve(__dirname, "../../../../.docs/knowledge/sharepoint/TKT/channels/migrate-tkt-ticket-channels-schema.js");
  const getSeam = (): any => (globalThis as any).window?.__TKT_TICKET_CHANNELS_MIGRATION_TEST__
    || (globalThis as any).__TKT_TICKET_CHANNELS_MIGRATION_TEST__;

  beforeEach(() => {
    jest.resetModules();
    delete (globalThis as any).__TKT_TICKET_CHANNELS_MIGRATION_TEST__;
    if ((globalThis as any).window) delete (globalThis as any).window.__TKT_TICKET_CHANNELS_MIGRATION_TEST__;
    require(scriptPath);
  });

  it("is dry-run guarded and uses bounded SharePoint pages", () => {
    const seam = getSeam();
    expect(seam.CONFIRMATION).toBe("APPLY_20260915_TKT_TICKET_CHANNELS");
    expect(seam.PAGE_SIZE).toBe(500);
  });

  it("plans additive schema, audited seeds and lookup backfill without changing legacy Channel", () => {
    const seam = getSeam();
    const plan = seam.buildPlan({
      channelList: undefined,
      ticketList: { Id: "tickets" },
      channelFields: {},
      channelLookupField: undefined,
      legacyChannelField: { TypeAsString: "Choice", FillInChoice: false },
      channels: [],
      tickets: [{ Id: 1, Channel: "Email" }, { Id: 2, Channel: "Hotline" }],
    });

    expect(plan.conflicts).toEqual([]);
    expect(plan.schemaOperations).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: "create-list" }),
      expect.objectContaining({ kind: "create-lookup", name: "ChannelId" }),
      expect.objectContaining({ kind: "enable-choice-fill-in", name: "Channel" }),
    ]));
    expect(plan.seedOperations.find((item: any) => item.code === "Email")).toMatchObject({
      isDefault: true,
      requiresRequesterEmail: true,
      isSystem: true,
    });
    expect(plan.backfillOperations).toHaveLength(2);
    expect(JSON.stringify(plan)).not.toContain("delete");
  });

  it("reports invalid legacy values instead of inferring aliases", () => {
    const seam = getSeam();
    const plan = seam.buildPlan({
      channelList: undefined,
      ticketList: { Id: "tickets" },
      channelFields: {},
      channelLookupField: undefined,
      legacyChannelField: { TypeAsString: "Choice", FillInChoice: true },
      channels: [],
      tickets: [{ Id: 3, Channel: "E mail" }],
    });
    expect(plan.conflicts).toEqual(expect.arrayContaining([expect.objectContaining({ reason: "legacy-code-invalid", code: "E mail" })]));
  });

  it("stops when an existing catalogue has no active default to avoid guessing", () => {
    const seam = getSeam();
    const plan = seam.buildPlan({
      channelList: { Id: "channels" },
      ticketList: { Id: "tickets" },
      channelFields: {},
      channelLookupField: { InternalName: "ChannelId" },
      legacyChannelField: { TypeAsString: "Choice", FillInChoice: true },
      channels: [{ Id: 1, ChannelCode: "Email", IsActive: true, IsDefault: false }],
      tickets: [],
    });
    expect(plan.conflicts).toContainEqual({ reason: "active-default-missing", suggestedCode: "Email" });
  });
});
