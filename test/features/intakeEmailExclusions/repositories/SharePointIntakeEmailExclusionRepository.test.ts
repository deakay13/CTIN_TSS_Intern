import { SharePointIntakeEmailExclusionRepository } from "@features/intakeEmailExclusions/repositories/SharePointIntakeEmailExclusionRepository";

describe("SharePointIntakeEmailExclusionRepository", () => {
  afterEach(() => jest.restoreAllMocks());

  it("reads bounded pages with audit expansion and maps rich note to text", async () => {
    const repository = new SharePointIntakeEmailExclusionRepository({} as any);
    const getAllItems = jest.spyOn(repository as any, "getAllItems").mockResolvedValue([
      {
        Id: 4,
        Title: "ops@example.com",
        MatchType: "Email",
        IsActive: 1,
        Note: "<div>Không tiếp nhận</div>",
        NormalizedKey: "Email:ops@example.com",
        Created: "2026-09-21T01:00:00Z",
        Author: { Title: "Nguyễn Văn A" },
        Modified: "2026-09-21T02:00:00Z",
        Editor: { Title: "Trần Văn B" },
      },
    ]);

    await expect(repository.list()).resolves.toEqual([
      expect.objectContaining({
        id: 4,
        value: "ops@example.com",
        note: "Không tiếp nhận",
        createdBy: "Nguyễn Văn A",
        modifiedBy: "Trần Văn B",
      }),
    ]);
    expect(getAllItems).toHaveBeenCalledWith(
      "TSS_IntakeEmailExclusions",
      expect.objectContaining({
        top: 200,
        select: expect.arrayContaining(["NormalizedKey", "Author/Title", "Editor/Title"]),
        expand: ["Author", "Editor"],
      }),
    );
  });

  it("writes the normalized key on create and update, but only active on toggle", async () => {
    const repository = new SharePointIntakeEmailExclusionRepository({} as any);
    const addItem = jest.spyOn(repository as any, "addItem").mockResolvedValue({ Id: 7 });
    const updateItem = jest.spyOn(repository as any, "updateItem").mockResolvedValue({ Id: 7 });
    jest.spyOn(repository as any, "getRequiredById").mockResolvedValue({
      id: 7,
      matchType: "Domain",
      value: "example.com",
      isActive: true,
      normalizedKey: "Domain:example.com",
    });
    const draft = {
      matchType: "Domain" as const,
      value: "example.com",
      isActive: true,
      note: "ghi chú",
      normalizedKey: "Domain:example.com",
    };

    await repository.create(draft);
    await repository.update(7, draft);
    await repository.setActive(7, false);

    expect(addItem).toHaveBeenCalledWith("TSS_IntakeEmailExclusions", {
      Title: "example.com",
      MatchType: "Domain",
      IsActive: true,
      Note: "ghi chú",
      NormalizedKey: "Domain:example.com",
    });
    expect(updateItem).toHaveBeenNthCalledWith(
      1,
      "TSS_IntakeEmailExclusions",
      7,
      expect.objectContaining({ NormalizedKey: "Domain:example.com" }),
    );
    expect(updateItem).toHaveBeenNthCalledWith(
      2,
      "TSS_IntakeEmailExclusions",
      7,
      { IsActive: false },
    );
    expect((repository as any).deleteItem).toBeDefined();
    expect((repository as any).delete).toBeUndefined();
  });
});
