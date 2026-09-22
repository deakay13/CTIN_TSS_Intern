const { planSupportPeriods, migrateProjectDeviceSupportPeriods } = require("../../../scripts/sharepoint/migrate-project-device-support-periods.js");

describe("support-period migration preflight", () => {
  function snapshot(): any {
    return {
      fields: [
        { InternalName: "ProjectPOId", TypeAsString: "Lookup", LookupList: "po-list", Required: true },
        { InternalName: "DeviceId", TypeAsString: "Lookup", LookupList: "device-list" },
        { InternalName: "ProjectPODeviceKey", TypeAsString: "Text", Required: true, Indexed: true, EnforceUniqueValues: true },
      ],
      projectListId: "project-list", poListId: "po-list", deviceListId: "device-list",
      rows: [{ Id: 10, ProjectPOId: { Id: 2 }, DeviceId: { Id: 3 }, ProjectPODeviceKey: "2|3" }],
      pos: [{ Id: 2, ProjectId: { Id: 1 } }], projects: [{ Id: 1 }], devices: [{ Id: 3 }],
    };
  }
  it("stages optional fields and preserves the existing relation identity", () => {
    const result = planSupportPeriods(snapshot());
    expect(result.blockers).toEqual([]);
    expect(result.plan).toContainEqual(expect.objectContaining({ action: "backfill", id: 10, projectId: 1 }));
    expect(result.plan[result.plan.length - 1]).toEqual({ action: "finalizeProject" });
    expect(result.plan.filter((p: any) => p.action === "createField").map((p: any) => p.name))
      .toEqual(["ProjectId", "SupportStartAt", "SupportEndAt"]);
  });
  it("accepts historical rows after migration and is idempotent", () => {
    const state = snapshot();
    state.fields[0].Required = false;
    state.fields.push({ InternalName: "ProjectId", TypeAsString: "Lookup", LookupList: "project-list", Required: true, Indexed: true },
      { InternalName: "SupportStartAt", TypeAsString: "DateTime" }, { InternalName: "SupportEndAt", TypeAsString: "DateTime" });
    state.rows[0].ProjectId = { Id: 1 };
    state.rows.push({ Id: 11, ProjectId: { Id: 1 }, DeviceId: { Id: 3 }, ProjectPODeviceKey: "legacy|1|3|none|none" });
    expect(planSupportPeriods(state)).toEqual({ blockers: [], plan: [] });
  });
  it("blocks orphan, mismatched and duplicate data before apply", () => {
    const state = snapshot();
    state.rows[0].ProjectId = { Id: 99 };
    state.rows.push({ ...state.rows[0], Id: 11 });
    state.devices = [];
    const result = planSupportPeriods(state);
    expect(result.blockers).toEqual(expect.arrayContaining(["Project mismatch: 10", "Orphan Device: 10", "Missing/duplicate key: 11"]));
  });
  it("blocks incompatible field types and lookup targets", () => {
    const state = snapshot();
    state.fields[0].LookupList = "wrong-list";
    state.fields.push({ InternalName: "SupportEndAt", TypeAsString: "Text" });
    expect(planSupportPeriods(state).blockers).toEqual(expect.arrayContaining(["Wrong lookup target: ProjectPOId", "Incompatible type: SupportEndAt"]));
  });

  it("runs browser dry-run without POST and rejects a non-allowlisted site", async () => {
    const state = snapshot();
    const fetchImpl = jest.fn(async (url: string) => {
      let body: unknown;
      if (url.includes("/fields?")) body = { value: state.fields };
      else if (url.includes("TSS_ProjectPODevices")) body = { value: state.rows };
      else if (url.includes("/items?")) body = { value: url.includes("TSS_ProjectPOs") ? state.pos : url.includes("TSS_Projects") ? state.projects : state.devices };
      else body = { Id: url.includes("TSS_ProjectPOs") ? state.poListId : url.includes("TSS_Projects") ? state.projectListId : state.deviceListId };
      return { ok: true, status: 200, json: async () => body };
    });
    const result = await migrateProjectDeviceSupportPeriods({ siteUrl: "https://ctinhn.sharepoint.com/sites/TestSite", apply: false, fetchImpl });
    expect(result.applied).toBe(false);
    expect(result.snapshot.rows).toEqual(state.rows);
    expect(fetchImpl.mock.calls.every(call => !call[0].includes("ProjectPOId/ProjectId"))).toBe(true);
    expect((fetchImpl.mock.calls as unknown[][]).every(call => (call[1] as { method: string }).method === "GET")).toBe(true);
    await expect(migrateProjectDeviceSupportPeriods({ siteUrl: "https://example.test/sites/TestSite", apply: true, fetchImpl })).rejects.toThrow("Wrong SharePoint site");
  });
});
