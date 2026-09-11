const migration = require("../../../../.docs/knowledge/sharepoint/MDM/project-device/migrate-tss-projects-device-optional.js");

export {};

const [SUPPORT_SITE, TEST_SITE] = migration.SITE_URLS;

function makeClient(initialRequired = true) {
  let required = initialRequired;
  let revision = 1;
  const etag = () => `\"${revision}\"`;
  return {
    readState: jest.fn(async () => ({
      listExists: true,
      fieldExists: true,
      internalName: "DeviceId",
      typeAsString: "LookupMulti",
      required,
      etag: etag(),
    })),
    setRequired: jest.fn(async (nextRequired: boolean, expectedEtag: string) => {
      if (expectedEtag !== "*" && expectedEtag !== etag()) throw new Error("Field metadata changed.");
      required = nextRequired;
      revision += 1;
    }),
  };
}

function makeResponse(payload: unknown, etag?: string) {
  return {
    ok: true,
    status: 200,
    text: async () => JSON.stringify(payload),
    headers: { get: (name: string) => name === "ETag" ? etag || null : null },
  };
}

describe("TSS_Projects DeviceId optional migration", () => {
  it("pins the target field and both supported sites", () => {
    expect(migration.MIGRATION_ID).toBe("20260911-tss-projects-device-optional-v1");
    expect(migration.LIST_TITLE).toBe("TSS_Projects");
    expect(migration.FIELD_NAME).toBe("DeviceId");
    expect(migration.SITE_URLS).toEqual([
      "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat",
      "https://ctinhn.sharepoint.com/sites/TestSite",
    ]);
  });

  it.each([
    [{ listExists: false }, "missing-list"],
    [{ listExists: true, fieldExists: false }, "missing-field"],
    [{ listExists: true, fieldExists: true, internalName: "Device", typeAsString: "LookupMulti", required: true }, "incompatible-field-contract"],
    [{ listExists: true, fieldExists: true, internalName: "DeviceId", typeAsString: "Lookup", required: true }, "incompatible-field-contract"],
  ])("fails closed for an incompatible schema %#", (state, reason) => {
    expect(migration.buildSitePlan(SUPPORT_SITE, state).conflicts)
      .toContainEqual(expect.objectContaining({ reason }));
  });

  it("plans one required=false update and is idempotent afterwards", () => {
    expect(migration.buildSitePlan(SUPPORT_SITE, {
      listExists: true, fieldExists: true, internalName: "DeviceId", typeAsString: "LookupMulti", required: true,
    })).toMatchObject({ operations: [{ kind: "set-required", value: false }], conflicts: [], alreadyCompliant: false });
    expect(migration.buildSitePlan(SUPPORT_SITE, {
      listExists: true, fieldExists: true, internalName: "DeviceId", typeAsString: "LookupMulti", required: false,
    })).toMatchObject({ operations: [], conflicts: [], alreadyCompliant: true });
  });

  it("dry-runs both sites without writing", async () => {
    const clients = { [SUPPORT_SITE]: makeClient(), [TEST_SITE]: makeClient() };
    const report = await migration.migrateTssProjectsDeviceOptionalBothSites({ clients });

    expect(report).toMatchObject({ dryRun: true, applied: false, complete: false });
    expect(clients[SUPPORT_SITE].setRequired).not.toHaveBeenCalled();
    expect(clients[TEST_SITE].setRequired).not.toHaveBeenCalled();
  });

  it("requires confirmation and preflights both sites before any write", async () => {
    const clients = {
      [SUPPORT_SITE]: makeClient(),
      [TEST_SITE]: { readState: jest.fn(async () => ({ listExists: false })), setRequired: jest.fn() },
    };
    await expect(migration.migrateTssProjectsDeviceOptionalBothSites({ apply: true, confirm: "WRONG", clients }))
      .rejects.toThrow("TSS_PROJECTS_DEVICE_OPTIONAL_CONFIRMATION_REQUIRED");
    await expect(migration.migrateTssProjectsDeviceOptionalBothSites({
      apply: true, confirm: migration.APPLY_CONFIRMATION, clients,
    })).rejects.toThrow("TSS_PROJECTS_DEVICE_OPTIONAL_SCHEMA_CONFLICT");
    expect(clients[SUPPORT_SITE].setRequired).not.toHaveBeenCalled();
  });

  it("writes Required=false with the ETag read from SharePoint", async () => {
    const fetchImpl = jest.fn()
      .mockResolvedValueOnce(makeResponse({ Id: "projects-list-id" }))
      .mockResolvedValueOnce(makeResponse({
        InternalName: "DeviceId", TypeAsString: "LookupMulti", Required: true,
      }, "\"12\""))
      .mockResolvedValueOnce(makeResponse({ FormDigestValue: "digest" }))
      .mockResolvedValueOnce(makeResponse(null));
    const client = migration.createSharePointClient(SUPPORT_SITE, { fetchImpl });

    const state = await client.readState();
    await client.setRequired(false, state.etag);

    expect(fetchImpl.mock.calls[3][1].headers["IF-MATCH"]).toBe("\"12\"");
    expect(JSON.parse(fetchImpl.mock.calls[3][1].body)).toEqual({ Required: false });
  });

  it("applies, verifies, and stays idempotent on both sites", async () => {
    const clients = { [SUPPORT_SITE]: makeClient(), [TEST_SITE]: makeClient() };
    const first = await migration.migrateTssProjectsDeviceOptionalBothSites({
      apply: true, confirm: migration.APPLY_CONFIRMATION, clients,
    });

    expect(first).toMatchObject({ applied: true, complete: true });
    expect(clients[SUPPORT_SITE].setRequired).toHaveBeenCalledWith(false, "\"1\"");
    expect(clients[TEST_SITE].setRequired).toHaveBeenCalledWith(false, "\"1\"");

    clients[SUPPORT_SITE].setRequired.mockClear();
    clients[TEST_SITE].setRequired.mockClear();
    const second = await migration.migrateTssProjectsDeviceOptionalBothSites({
      apply: true, confirm: migration.APPLY_CONFIRMATION, clients,
    });
    expect(second).toMatchObject({ applied: false, alreadyCompliant: true, complete: true });
    expect(clients[SUPPORT_SITE].setRequired).not.toHaveBeenCalled();
    expect(clients[TEST_SITE].setRequired).not.toHaveBeenCalled();
  });
});
