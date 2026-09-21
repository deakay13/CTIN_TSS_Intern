import { IntakeRequestRepository } from "@features/intakeRequest/repositories/IntakeRequestRepository";

const row = (id: number) => ({
  Id: id,
  IntakeCode: `INT-${id}`,
  SourceType: "Email",
  SenderName: "Sender",
  SenderEmail: `sender${id}@example.com`,
  Subject: `Subject ${id}`,
  BodyOriginal: "Body",
  ReceivedAt: "2026-09-21T00:00:00Z",
  Status: "Confirmed",
});

describe("IntakeRequestRepository.getIntakesByIds", () => {
  afterEach(() => jest.restoreAllMocks());

  it("deduplicates IDs, queries SharePoint in bounded chunks, and keeps input order", async () => {
    const repository = new IntakeRequestRepository({} as any);
    const getItems = jest.spyOn(repository, "getItems").mockImplementation(async (_list, options) => {
      const ids = String(options.filter).match(/\d+/g)?.map(Number) || [];
      return { items: ids.map(row), nextLink: undefined };
    });
    const fullList = jest.spyOn(repository, "getIntakeRequests");
    const ids = [...Array.from({ length: 51 }, (_, index) => index + 1), 1];

    const result = await repository.getIntakesByIds(ids);

    expect(result).toHaveLength(51);
    expect(result[0].id).toBe(1);
    expect(result[50].id).toBe(51);
    expect(getItems).toHaveBeenCalledTimes(2);
    expect(getItems.mock.calls.every((call) => Number(call[1]?.top) < 5000)).toBe(true);
    expect(fullList).not.toHaveBeenCalled();
  });

  it("reads bridge candidates once for negative IDs", async () => {
    const repository = new IntakeRequestRepository({} as any);
    const bridge = jest.spyOn(repository as any, "getBridgeIntakeRequests").mockResolvedValue([
      { ...row(3), id: -3, recordOrigin: "bridge", bridgeIntakeId: 3 },
      { ...row(4), id: -4, recordOrigin: "bridge", bridgeIntakeId: 4 },
    ]);

    await expect(repository.getIntakesByIds([-4, -3, -4])).resolves.toEqual([
      expect.objectContaining({ id: -4 }),
      expect.objectContaining({ id: -3 }),
    ]);
    expect(bridge).toHaveBeenCalledTimes(1);
  });
});
