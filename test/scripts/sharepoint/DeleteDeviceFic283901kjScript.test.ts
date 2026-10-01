const script = require("../../../scripts/sharepoint/delete-device-fic283901kj-console.js");

const DEVICE_ID = 7;

// In-memory SharePoint: enough to see what the script reads, writes and in which order.
const makeClient = (overrides: Record<string, any> = {}) => {
  const state: any = {
    devices: [{ Id: DEVICE_ID, DeviceCode: "FIC283901KJ" }],
    poDevices: [{ Id: 100, DeviceIdId: DEVICE_ID }],
    tickets: [{ Id: 3076, TicketCode: "TSS-202609-0043", DeviceIdId: DEVICE_ID }],
    projects: [{ Id: 143, ProjectCode: "LIVNCBB24161", deviceIds: [DEVICE_ID, 8, 9] }],
    blockers: {} as Record<string, any[]>,
    ignoreProjectWrite: false,
    ops: [] as string[],
    ...overrides,
  };
  const referencing = (rows: any[]) => rows.filter((row) => row.DeviceIdId === DEVICE_ID);
  const client = {
    getAll: jest.fn(async (list: string, query: any = {}) => {
      if (list === "TSS_Devices") return state.devices;
      if (list === "TSS_ProjectPODevices") return referencing(state.poDevices);
      if (list === "TSS_Tickets") return referencing(state.tickets);
      if (list === "TSS_Projects") {
        return state.projects.map((p: any) => ({ Id: p.Id, ProjectCode: p.ProjectCode, DeviceId: p.deviceIds.map((Id: number) => ({ Id })) }));
      }
      return state.blockers[`${list}|${query.filter}`] || [];
    }),
    getItemVerbose: jest.fn(async (list: string, id: number) => {
      const project = state.projects.find((p: any) => p.Id === id);
      const data = list === "TSS_Projects" ? { Id: id, DeviceId: { results: project.deviceIds.map((Id: number) => ({ Id })) } } : { Id: id };
      return { data, etag: `"etag-${list}-${id}"` };
    }),
    mergeItem: jest.fn(async (list: string, id: number, payload: any) => {
      state.ops.push(`merge ${list}#${id}`);
      if (list === "TSS_Projects" && !state.ignoreProjectWrite) state.projects[0].deviceIds = payload.DeviceIdId.results;
      if (list === "TSS_Tickets") state.tickets.find((t: any) => t.Id === id).DeviceIdId = payload.DeviceIdId;
    }),
    recycleItem: jest.fn(async (list: string, id: number) => {
      state.ops.push(`recycle ${list}#${id}`);
      if (list === "TSS_ProjectPODevices") state.poDevices = state.poDevices.filter((row: any) => row.Id !== id);
    }),
  };
  return { client, state };
};

describe("delete-device-fic283901kj-console", () => {
  it("dry-run reports the plan and changes nothing", async () => {
    const { client, state } = makeClient();

    const report = await script.deleteDevice({ client });

    expect(report.mode).toBe("dry-run");
    expect(report.aborted).toBeNull();
    expect(report.references.projects).toEqual([{ Id: 143, ProjectCode: "LIVNCBB24161", linkedDeviceCount: 3 }]);
    expect(report.references.tickets).toHaveLength(1);
    expect(report.references.poDevices).toHaveLength(1);
    expect(state.ops).toEqual([]);
  });

  it("does not write unless apply is exactly true", async () => {
    const { client, state } = makeClient();

    await script.deleteDevice({ client, apply: "yes" });

    expect(state.ops).toEqual([]);
  });

  it("apply unlinks project and ticket, recycles the link, then the device, in that order", async () => {
    const { client, state } = makeClient();

    const report = await script.deleteDevice({ client, apply: true });

    expect(report.aborted).toBeNull();
    expect(state.ops).toEqual([
      "merge TSS_Projects#143",
      "merge TSS_Tickets#3076",
      "recycle TSS_ProjectPODevices#100",
      "recycle TSS_Devices#7",
    ]);
    expect(client.mergeItem).toHaveBeenCalledWith("TSS_Projects", 143, { DeviceIdId: { results: [8, 9] } }, '"etag-TSS_Projects-143"');
    expect(client.mergeItem).toHaveBeenCalledWith("TSS_Tickets", 3076, { DeviceIdId: null }, '"etag-TSS_Tickets-3076"');
    expect(report.backup.projects).toEqual([{ Id: 143, ProjectCode: "LIVNCBB24161", previousDeviceIds: [7, 8, 9] }]);
    expect(report.backup.tickets).toEqual([{ Id: 3076, TicketCode: "TSS-202609-0043", previousDeviceId: DEVICE_ID }]);
  });

  it.each([
    ["RMA case", { "TSS_RMACases|OldDeviceIdId eq 7": [{ Id: 1 }] }],
    ["intake request", { "TSS_IntakeRequests|SuggestedSerialId eq 7": [{ Id: 2 }] }],
  ])("aborts before any write when a %s still uses the device", async (_label, blockers) => {
    const { client, state } = makeClient({ blockers });

    const report = await script.deleteDevice({ client, apply: true });

    expect(report.aborted).toContain("Thiết bị còn được RMA");
    expect(state.ops).toEqual([]);
  });

  it.each([[[]], [[{ Id: 1 }, { Id: 2 }]]])("aborts unless exactly one device matches (%j)", async (devices) => {
    const { client, state } = makeClient({ devices });

    const report = await script.deleteDevice({ client, apply: true });

    expect(report.aborted).toContain("Cần đúng 1 thiết bị");
    expect(state.ops).toEqual([]);
  });

  it("stops after the project write when the read-back does not match, leaving ticket and device alone", async () => {
    const { client, state } = makeClient({ ignoreProjectWrite: true });

    const report = await script.deleteDevice({ client, apply: true });

    expect(report.aborted).toContain("Gỡ thiết bị khỏi dự án LIVNCBB24161");
    expect(state.ops).toEqual(["merge TSS_Projects#143"]);
  });
});
