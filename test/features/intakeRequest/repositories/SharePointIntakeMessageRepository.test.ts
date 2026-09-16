import SharePointIntakeMessageRepository from "@features/intakeRequest/repositories/SharePointIntakeMessageRepository";

const fakeContext = () => ({
  spHttpClient: {},
  pageContext: { user: { email: "tester@ctin.vn" } },
} as any);

describe("SharePointIntakeMessageRepository", () => {
  describe("listByIntakeId", () => {
    it("queries TSS_IntakeMessages filtered by parent IntakeId, ordered by SequenceNo", async () => {
      const repo = new SharePointIntakeMessageRepository(fakeContext());
      const getItems = jest.spyOn(repo, "getItems").mockResolvedValue({
        items: [{ Id: 1, IntakeId: { Id: 152 }, Subject: "S", SenderEmail: "a@b.com", BodyOriginal: "B", ReceivedAt: "2026-09-16T00:00:00Z" }],
      } as any);

      const result = await repo.listByIntakeId(152);

      expect(getItems).toHaveBeenCalledWith("TSS_IntakeMessages", expect.objectContaining({
        filter: "IntakeId/Id eq 152",
        orderBy: [{ field: "SequenceNo", ascending: true }],
      }));
      expect(result).toHaveLength(1);
      expect(result[0].intakeId).toBe(152);
    });

    it("returns an empty array instead of throwing when the list is not migrated on this site", async () => {
      const repo = new SharePointIntakeMessageRepository(fakeContext());
      jest.spyOn(repo, "getItems").mockRejectedValue(new Error("SharePoint 404: TSS_IntakeMessages"));

      await expect(repo.listByIntakeId(1)).resolves.toEqual([]);
    });

    it("returns an empty array when there is no SPFx context (SSR/mock mode)", async () => {
      const repo = new SharePointIntakeMessageRepository(undefined);
      await expect(repo.listByIntakeId(1)).resolves.toEqual([]);
    });
  });

  describe("getByIdempotencyKey", () => {
    it("filters by the escaped IdempotencyKey", async () => {
      const repo = new SharePointIntakeMessageRepository(fakeContext());
      const getItems = jest.spyOn(repo, "getItems").mockResolvedValue({ items: [] } as any);

      await repo.getByIdempotencyKey("email:c_htkt@ctin.vn:<msg's-id@example.com>");

      expect(getItems).toHaveBeenCalledWith("TSS_IntakeMessages", expect.objectContaining({
        filter: "IdempotencyKey eq 'email:c_htkt@ctin.vn:<msg''s-id@example.com>'",
        top: 1,
      }));
    });
  });

  describe("findCandidatesByReplyReference", () => {
    it("builds an OR'd filter across candidate InternetMessageIds and expands IntakeId/Status", async () => {
      const repo = new SharePointIntakeMessageRepository(fakeContext());
      const getItems = jest.spyOn(repo, "getItems").mockResolvedValue({ items: [] } as any);

      await repo.findCandidatesByReplyReference(["<a@example.com>", "<b@example.com>"]);

      expect(getItems).toHaveBeenCalledWith("TSS_IntakeMessages", expect.objectContaining({
        filter: "(InternetMessageId eq '<a@example.com>' or InternetMessageId eq '<b@example.com>')",
        expand: ["IntakeId"],
      }));
    });

    it("excludes candidates whose Intake is already converted (Confirmed/Routed)", async () => {
      const repo = new SharePointIntakeMessageRepository(fakeContext());
      jest.spyOn(repo, "getItems").mockResolvedValue({
        items: [
          { IntakeId: { Id: 1, Status: "New" }, InternetMessageId: "<a@example.com>" },
          { IntakeId: { Id: 2, Status: "Confirmed" }, InternetMessageId: "<b@example.com>" },
          { IntakeId: { Id: 3, Status: "Routed" }, InternetMessageId: "<c@example.com>" },
          { IntakeId: { Id: 4, Status: "NeedsReview" }, InternetMessageId: "<d@example.com>" },
        ],
      } as any);

      const result = await repo.findCandidatesByReplyReference(["<a@example.com>", "<b@example.com>", "<c@example.com>", "<d@example.com>"]);

      expect(result.map((c) => c.intakeId)).toEqual([1, 4]);
    });

    it("returns an empty array for an empty input", async () => {
      const repo = new SharePointIntakeMessageRepository(fakeContext());
      const getItems = jest.spyOn(repo, "getItems");
      await expect(repo.findCandidatesByReplyReference([])).resolves.toEqual([]);
      expect(getItems).not.toHaveBeenCalled();
    });
  });

  describe("create", () => {
    const baseInput = {
      intakeId: 152,
      sequenceNo: 1,
      isPrimary: true,
      subject: "S",
      senderEmail: "a@b.com",
      senderName: "A",
      bodyOriginal: "Body",
      receivedAt: "2026-09-16T00:00:00Z",
      idempotencyKey: "email:c_htkt@ctin.vn:<msg-001@example.com>",
    };

    it("returns the existing row without writing when the idempotency key already exists", async () => {
      const repo = new SharePointIntakeMessageRepository(fakeContext());
      jest.spyOn(repo, "getItems").mockResolvedValue({
        items: [{ Id: 9, IntakeId: { Id: 152 }, Subject: "S", SenderEmail: "a@b.com", BodyOriginal: "Body", ReceivedAt: "2026-09-16T00:00:00Z" }],
      } as any);
      const addItem = jest.spyOn(repo, "addItem");

      const result = await repo.create(baseInput);

      expect(result.id).toBe(9);
      expect(addItem).not.toHaveBeenCalled();
    });

    it("creates a new item and re-reads it when there is no existing idempotency key match", async () => {
      const repo = new SharePointIntakeMessageRepository(fakeContext());
      jest.spyOn(repo, "getItems").mockResolvedValue({ items: [] } as any);
      const addItem = jest.spyOn(repo, "addItem").mockResolvedValue({ Id: 10 } as any);
      const getItemById = jest.spyOn(repo, "getItemById").mockResolvedValue({
        Id: 10, IntakeId: { Id: 152 }, Subject: "S", SenderEmail: "a@b.com", BodyOriginal: "Body", ReceivedAt: "2026-09-16T00:00:00Z",
      } as any);

      const result = await repo.create(baseInput);

      expect(addItem).toHaveBeenCalledWith("TSS_IntakeMessages", expect.objectContaining({
        IntakeIdId: 152,
        SequenceNo: 1,
        IsPrimary: true,
        IdempotencyKey: baseInput.idempotencyKey,
      }));
      expect(getItemById).toHaveBeenCalled();
      expect(result.id).toBe(10);
    });

    it("reconciles by idempotency key instead of throwing when the write races a concurrent duplicate", async () => {
      const repo = new SharePointIntakeMessageRepository(fakeContext());
      const getItemsSpy = jest.spyOn(repo, "getItems")
        .mockResolvedValueOnce({ items: [] } as any) // pre-check: no duplicate yet
        .mockResolvedValueOnce({
          items: [{ Id: 11, IntakeId: { Id: 152 }, Subject: "S", SenderEmail: "a@b.com", BodyOriginal: "Body", ReceivedAt: "2026-09-16T00:00:00Z" }],
        } as any); // post-failure reconciliation
      jest.spyOn(repo, "addItem").mockRejectedValue(new Error("SharePoint 409: conflict"));

      const result = await repo.create(baseInput);

      expect(result.id).toBe(11);
      expect(getItemsSpy).toHaveBeenCalledTimes(2);
    });
  });
});
