import SeverityRepository from "@features/supportCatalog/repositories/SeverityRepository";

describe("SeverityRepository", () => {
  it("maps the SharePoint severity catalog in level order", async () => {
    const repository = new SeverityRepository({} as never);
    jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [
        { Id: 2, SeverityCode: "High", Level: "2" },
        { Id: 1, SeverityCode: "Critical", Level: "1" },
      ],
    });

    const severities = await repository.list();

    expect(severities).toEqual([
      { id: 1, code: "Critical", level: "1" },
      { id: 2, code: "High", level: "2" },
    ]);
  });
});

