const checkScript = require("../../../scripts/sharepoint/check-ticket-related-records-console.js");
const cleanupScript = require("../../../scripts/sharepoint/cleanup-ticket-related-records-console.js");

const response = (body: unknown) => Promise.resolve({
  ok: true,
  text: async () => JSON.stringify(body),
});

describe("ticket related-record SharePoint scripts", () => {
  it("cleans RMA events before RMA cases", () => {
    const rmaLists = cleanupScript.CLEANUP_LISTS
      .filter((entry: { list: string }) => entry.list.startsWith("TSS_RMA"))
      .map((entry: { list: string; field: string }) => ({ list: entry.list, field: entry.field }));

    expect(rmaLists).toEqual([
      { list: "TSS_RMAEvents", field: "TicketIdId" },
      { list: "TSS_RMACases", field: "TicketIdId" },
    ]);
  });

  it("follows every continuation page when checking related records", async () => {
    const fetchImpl = jest.fn()
      .mockImplementationOnce(() => response({
        value: [{ Id: 1 }],
        "@odata.nextLink": "https://example.test/page-2",
      }))
      .mockImplementationOnce(() => response({ value: [{ Id: 2 }] }));
    const client = checkScript.createBrowserClient({ siteUrl: "https://example.test", fetchImpl });

    await expect(client.countByLookup("TSS_TicketActivities", "TicketIdId", 42))
      .resolves.toEqual({ count: 2, ids: [1, 2] });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("loads complete related rows across continuation pages", async () => {
    const fetchImpl = jest.fn()
      .mockImplementationOnce(() => response({
        value: [{ Id: 1, SlaStatus: "Met" }],
        "@odata.nextLink": "https://example.test/page-2",
      }))
      .mockImplementationOnce(() => response({
        value: [{ Id: 2, EventType: "Resolved" }],
      }));
    const client = checkScript.createBrowserClient({ siteUrl: "https://example.test", fetchImpl });

    await expect(client.listByLookup("TSS_TicketSLA", "TicketIdId", 3059))
      .resolves.toEqual([
        { Id: 1, SlaStatus: "Met" },
        { Id: 2, EventType: "Resolved" },
      ]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[0][0]).toContain("$select=*");
    expect(fetchImpl.mock.calls[0][0]).toContain("TicketIdId%20eq%203059");
  });

  it("loads the full ticket item by SharePoint id", async () => {
    const fetchImpl = jest.fn(() => response({ Id: 3059, TicketCode: "TSS-202609-0026" }));
    const client = checkScript.createBrowserClient({ siteUrl: "https://example.test", fetchImpl });

    await expect(client.getTicket(3059)).resolves.toEqual({
      Id: 3059,
      TicketCode: "TSS-202609-0026",
    });
    expect(fetchImpl.mock.calls[0][0]).toContain("TSS_Tickets");
    expect(fetchImpl.mock.calls[0][0]).toContain("/items(3059)?$select=*");
  });

  it("follows every continuation page before cleaning related records", async () => {
    const fetchImpl = jest.fn()
      .mockImplementationOnce(() => response({
        value: [{ Id: 11 }],
        "@odata.nextLink": "https://example.test/page-2",
      }))
      .mockImplementationOnce(() => response({ value: [{ Id: 12 }] }));
    const client = cleanupScript.createBrowserClient({ siteUrl: "https://example.test", fetchImpl });

    await expect(client.findIdsByLookup("TSS_TicketActivities", "TicketIdId", 42))
      .resolves.toEqual([11, 12]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});
