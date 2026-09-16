import SharePointTicketNumberCounterRepository from "@features/tickets/adapters/sharepointAdapter/SharePointTicketNumberCounterRepository";

describe("SharePointTicketNumberCounterRepository", () => {
  const buildContext = () => ({
    pageContext: { web: { absoluteUrl: "https://ctin.sharepoint.com/sites/tss" } },
    spHttpClient: {
      get: jest.fn(),
      post: jest.fn(),
    },
  } as any);

  it("seeds LastSequence from the resolver when the counter item does not exist yet", async () => {
    const context = buildContext();
    const resolveInitialSequence = jest.fn().mockResolvedValue(7);
    const repo = new SharePointTicketNumberCounterRepository(context, resolveInitialSequence);

    jest.spyOn(repo, "getItems").mockResolvedValue({ items: [], nextLink: undefined });
    const addItem = jest.spyOn(repo, "addItem").mockResolvedValue({ Id: 1 });

    const result = await repo.incrementAndGet("TSS-202609");

    expect(resolveInitialSequence).toHaveBeenCalledWith("TSS-202609");
    expect(addItem).toHaveBeenCalledWith(expect.any(String), { Title: "TSS-202609", LastSequence: 8 });
    expect(result).toBe(8);
  });

  it("starts at 1 when no resolver is configured", async () => {
    const context = buildContext();
    const repo = new SharePointTicketNumberCounterRepository(context);

    jest.spyOn(repo, "getItems").mockResolvedValue({ items: [], nextLink: undefined });
    const addItem = jest.spyOn(repo, "addItem").mockResolvedValue({ Id: 1 });

    const result = await repo.incrementAndGet("TSS-202609");

    expect(addItem).toHaveBeenCalledWith(expect.any(String), { Title: "TSS-202609", LastSequence: 1 });
    expect(result).toBe(1);
  });

  it("increments an existing counter via a conditional ETag update, without consulting the resolver", async () => {
    const context = buildContext();
    const resolveInitialSequence = jest.fn();
    const repo = new SharePointTicketNumberCounterRepository(context, resolveInitialSequence);

    jest.spyOn(repo, "getItems").mockResolvedValue({
      items: [{ Id: 5, Title: "TSS-202609", LastSequence: 10, "@odata.etag": "\"1\"" }],
      nextLink: undefined,
    });
    jest.spyOn(repo, "ensureListItemEntityType").mockResolvedValue("SP.Data.TSS_x005f_TicketNumberCountersListItem");
    context.spHttpClient.post.mockResolvedValue({ ok: true, status: 200, text: async () => "" });

    const result = await repo.incrementAndGet("TSS-202609");

    expect(resolveInitialSequence).not.toHaveBeenCalled();
    expect(result).toBe(11);
    expect(context.spHttpClient.post).toHaveBeenCalledTimes(1);
    const [, , options] = context.spHttpClient.post.mock.calls[0];
    expect(options.headers["IF-MATCH"]).toBe("\"1\"");
    expect(JSON.parse(options.body).LastSequence).toBe(11);
  });

  it("retries against the fresh value after a 412 ETag conflict instead of returning a collided number", async () => {
    const context = buildContext();
    const repo = new SharePointTicketNumberCounterRepository(context);

    jest.spyOn(repo, "getItems")
      .mockResolvedValueOnce({ items: [{ Id: 5, Title: "TSS-202609", LastSequence: 10, "@odata.etag": "\"1\"" }], nextLink: undefined })
      .mockResolvedValueOnce({ items: [{ Id: 5, Title: "TSS-202609", LastSequence: 11, "@odata.etag": "\"2\"" }], nextLink: undefined });
    jest.spyOn(repo, "ensureListItemEntityType").mockResolvedValue("SP.Data.TSS_x005f_TicketNumberCountersListItem");
    context.spHttpClient.post
      .mockResolvedValueOnce({ ok: false, status: 412, text: async () => "" })
      .mockResolvedValueOnce({ ok: true, status: 200, text: async () => "" });

    const result = await repo.incrementAndGet("TSS-202609");

    expect(result).toBe(12);
    expect(context.spHttpClient.post).toHaveBeenCalledTimes(2);
  });

  it("re-reads instead of failing when a concurrent request wins the race to create the counter item", async () => {
    const context = buildContext();
    const repo = new SharePointTicketNumberCounterRepository(context, jest.fn().mockResolvedValue(0));

    jest.spyOn(repo, "getItems")
      .mockResolvedValueOnce({ items: [], nextLink: undefined })
      .mockResolvedValueOnce({ items: [{ Id: 9, Title: "TSS-202609", LastSequence: 1, "@odata.etag": "\"1\"" }], nextLink: undefined });
    jest.spyOn(repo, "addItem").mockRejectedValue(new Error("duplicate Title"));
    jest.spyOn(repo, "ensureListItemEntityType").mockResolvedValue("SP.Data.TSS_x005f_TicketNumberCountersListItem");
    context.spHttpClient.post.mockResolvedValue({ ok: true, status: 200, text: async () => "" });

    const result = await repo.incrementAndGet("TSS-202609");

    expect(result).toBe(2);
  });

  describe("advanceTo", () => {
    it("raises LastSequence to the given minimum via a conditional update", async () => {
      const context = buildContext();
      const repo = new SharePointTicketNumberCounterRepository(context);

      jest.spyOn(repo, "getItems").mockResolvedValue({
        items: [{ Id: 5, Title: "TSS-202609", LastSequence: 5, "@odata.etag": "\"1\"" }],
        nextLink: undefined,
      });
      jest.spyOn(repo, "ensureListItemEntityType").mockResolvedValue("SP.Data.TSS_x005f_TicketNumberCountersListItem");
      context.spHttpClient.post.mockResolvedValue({ ok: true, status: 200, text: async () => "" });

      await repo.advanceTo("TSS-202609", 20);

      expect(context.spHttpClient.post).toHaveBeenCalledTimes(1);
      const [, , options] = context.spHttpClient.post.mock.calls[0];
      expect(JSON.parse(options.body).LastSequence).toBe(20);
    });

    it("is a no-op when the counter is already at or past the minimum", async () => {
      const context = buildContext();
      const repo = new SharePointTicketNumberCounterRepository(context);

      jest.spyOn(repo, "getItems").mockResolvedValue({
        items: [{ Id: 5, Title: "TSS-202609", LastSequence: 25, "@odata.etag": "\"1\"" }],
        nextLink: undefined,
      });

      await repo.advanceTo("TSS-202609", 20);

      expect(context.spHttpClient.post).not.toHaveBeenCalled();
    });

    it("is a no-op when the counter item does not exist yet", async () => {
      const context = buildContext();
      const repo = new SharePointTicketNumberCounterRepository(context);

      jest.spyOn(repo, "getItems").mockResolvedValue({ items: [], nextLink: undefined });

      await repo.advanceTo("TSS-202609", 20);

      expect(context.spHttpClient.post).not.toHaveBeenCalled();
    });
  });
});
