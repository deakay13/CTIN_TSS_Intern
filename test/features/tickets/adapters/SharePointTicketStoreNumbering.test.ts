import SharePointTicketStore from "@features/tickets/adapters/sharepointAdapter/SharePointTicketStore";

describe("SharePointTicketStore ticket-numbering support", () => {
  const buildStore = () => new SharePointTicketStore({
    pageContext: { web: { absoluteUrl: "https://ctin.sharepoint.com/sites/tss" } },
    spHttpClient: { get: jest.fn(), post: jest.fn() },
  } as any);

  describe("findLatestSequence", () => {
    it("extracts the sequence number from the highest matching TicketCode", async () => {
      const store = buildStore();
      const getItems = jest.spyOn(store, "getItems").mockResolvedValue({
        items: [{ TicketCode: "TSS-202609-0037" }],
        nextLink: undefined,
      });

      await expect(store.findLatestSequence("TSS-202609")).resolves.toBe(37);
      expect(getItems).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
        filter: "startswith(TicketCode,'TSS-202609-')",
        orderBy: [{ field: "TicketCode", ascending: false }],
        top: 1,
      }));
    });

    it("returns 0 when no Ticket exists yet for that month", async () => {
      const store = buildStore();
      jest.spyOn(store, "getItems").mockResolvedValue({ items: [], nextLink: undefined });

      await expect(store.findLatestSequence("TSS-202609")).resolves.toBe(0);
    });

    it("sanitizes a prefix containing a single quote before building the filter", async () => {
      const store = buildStore();
      const getItems = jest.spyOn(store, "getItems").mockResolvedValue({ items: [], nextLink: undefined });

      await store.findLatestSequence("TSS'202609");

      expect(getItems).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
        filter: "startswith(TicketCode,'TSS''202609-')",
      }));
    });
  });
});
