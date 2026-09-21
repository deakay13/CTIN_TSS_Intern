const checkScript = require("../../../scripts/sharepoint/check-ticket-related-records-console.js");
const cleanupScript = require("../../../scripts/sharepoint/cleanup-ticket-related-records-console.js");

const response = (body: unknown) => Promise.resolve({
  ok: true,
  text: async () => JSON.stringify(body),
});

describe("ticket related-record SharePoint scripts", () => {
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
