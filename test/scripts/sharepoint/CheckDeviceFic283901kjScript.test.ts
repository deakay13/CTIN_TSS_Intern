const script = require("../../../scripts/sharepoint/check-device-fic283901kj-console.js");

type Query = { filter?: string };

const makeClient = (table: Record<string, unknown[]>, lists: unknown[] = []) => ({
  getAll: jest.fn(async (list: string, query: Query = {}) => table[`${list}|${query.filter || ""}`] || []),
  getLists: jest.fn(async () => lists),
});

describe("check-device-fic283901kj-console", () => {
  it("stops after the device lookup when the serial is not in TSS_Devices", async () => {
    const client = makeClient({});

    const report = await script.checkDeviceReferences({ client });

    expect(report.devices).toEqual([]);
    expect(report.projects).toEqual([]);
    expect(client.getAll.mock.calls.filter(([list]: string[]) => list !== "TSS_Devices")).toEqual([]);
  });

  it("collects references, ticket history, project links and text matches", async () => {
    const client = makeClient({
      "TSS_Devices|SerialNumberNormalized eq 'FIC283901KJ'": [{ Id: 7, DeviceCode: "FIC283901KJ" }],
      "TSS_ProjectPODevices|DeviceIdId eq 7": [{ Id: 100 }],
      "TSS_Tickets|DeviceIdId eq 7": [{ Id: 3059 }],
      "TSS_Tickets|SerialNumber eq 'FIC283901KJ'": [{ Id: 3059 }],
      "TSS_Projects|": [{ Id: 1, ProjectCode: "P1", DeviceId: [{ Id: 7 }] }, { Id: 2, ProjectCode: "P2", DeviceId: [{ Id: 8 }, { Id: 9 }] }],
      "TSS_NotificationLogs|": [{ Id: 2, Body: "Lỗi thiết bị fic283901kj" }, { Id: 3, Body: "khác" }],
      "TSS_TicketActivities|TicketIdId eq 3059": [{ Id: 11 }],
      "TSS_RMACases|TicketIdId eq 3059": [{ Id: 5 }],
      "TSS_RMAEvents|RmaCaseIdId eq 5": [{ Id: 9 }],
    }, [
      { Title: "TSS_Devices", ItemCount: 44859, Hidden: false },
      { Title: "TSS_NotificationLogs", ItemCount: 2, Hidden: false },
      { Title: "TSS_Projects", ItemCount: 2, Hidden: false },
      { Title: "SitePages", ItemCount: 1, Hidden: false },
    ]);

    const report = await script.checkDeviceReferences({ client });

    expect(report.projects).toEqual([{ Id: 1, ProjectCode: "P1", linkedDeviceCount: 1, onlyDeviceInProject: true }]);
    const nonEmpty = Object.entries(report.summary).filter(([, count]) => count !== 0);
    expect(Object.fromEntries(nonEmpty)).toEqual({
      TSS_NotificationLogs: 1,
      TSS_ProjectPODevices: 1,
      TSS_RMACases: 1,
      TSS_RMAEvents: 1,
      TSS_TicketActivities: 1,
      TSS_Tickets: 1,
    });
    expect(report.summary.TSS_TicketSLA).toBe(0);
    expect(report.found.TSS_Tickets[0].via).toHaveLength(2);
    expect(report.found.TSS_NotificationLogs[0].via).toEqual(["text:Body"]);
    expect(report.skippedLists).toEqual([expect.objectContaining({ list: "TSS_Devices" })]);
    expect(report.errors).toEqual([]);
  });

  it("records a failed query in errors and keeps going", async () => {
    const client = makeClient({});
    client.getAll.mockImplementation(async (list: string) => {
      if (list === "TSS_RMACases") throw new Error("boom");
      return list === "TSS_Devices" ? [{ Id: 7 }] : [];
    });

    const report = await script.checkDeviceReferences({ client });

    expect(report.errors).toEqual(expect.arrayContaining([expect.objectContaining({ list: "TSS_RMACases", message: "boom" })]));
    expect(report.devices).toHaveLength(1);
  });
});
