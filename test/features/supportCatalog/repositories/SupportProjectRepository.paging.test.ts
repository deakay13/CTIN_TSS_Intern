import SupportProjectRepository from "../../../../src/features/supportCatalog/repositories/SupportProjectRepository";

describe("SupportProjectRepository paging", () => {
  let repository: SupportProjectRepository;

  beforeEach(() => {
    repository = new SupportProjectRepository({
      pageContext: { web: { absoluteUrl: "https://contoso.sharepoint.com/sites/tss" } },
      spHttpClient: { get: jest.fn(), post: jest.fn() },
    } as any);
  });

  it("resolves a customer code once, then loads a single project page", async () => {
    const getItems = jest.spyOn(repository, "getItems")
      .mockResolvedValueOnce({ items: [{ Id: 7 }], nextLink: undefined })
      .mockResolvedValueOnce({
        items: [{
          Id: 50,
          ProjectCode: "PRJ-2026-TEST",
          ProjectName: "Dự án Thử nghiệm",
          CustomerId: { Id: 7, CustomerCode: "CUST-001", CustomerName: "VNPT" },
          ServiceStartDate: "2026-01-01T00:00:00Z",
          ServiceEndDate: "2026-12-31T00:00:00Z",
        }],
        nextLink: "https://contoso.sharepoint.com/project-page-2",
      });

    const page = await repository.getPage({
      pageSize: 20,
      customerCode: "CUST-001",
      region: "North",
    });

    expect(page.items.map((item) => item.code)).toEqual(["PRJ-2026-TEST"]);
    expect(page.nextLink).toBe("https://contoso.sharepoint.com/project-page-2");
    expect(getItems).toHaveBeenNthCalledWith(
      1,
      expect.any(String),
      expect.objectContaining({
        filter: "CustomerCode eq 'CUST-001'",
        top: 1,
      }),
    );
    expect(getItems).toHaveBeenNthCalledWith(
      2,
      expect.any(String),
      expect.objectContaining({
        top: 20,
        filter: "CustomerIdId eq 7 and Region eq 'Miền Bắc'",
      }),
    );
  });

  it("uses the nextLink directly for the next project page", async () => {
    jest.spyOn(repository, "getItemsByUrl").mockResolvedValue({
      items: [{ Id: 51, ProjectCode: "PRJ-2026-NEXT" }],
      nextLink: undefined,
    });

    const page = await repository.getPage({
      pageSize: 10,
      nextLink: "https://contoso.sharepoint.com/project-page-2",
    });

    expect(page.items.map((item) => item.code)).toEqual(["PRJ-2026-NEXT"]);
    expect(repository.getItemsByUrl).toHaveBeenCalledWith(
      "https://contoso.sharepoint.com/project-page-2",
    );
  });

  it("limits server keyword search to scalar text fields", async () => {
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] });

    await repository.getPage({ pageSize: 10, keyword: "PRJ-001" });

    expect(getItems).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        keyword: "PRJ-001",
        keywordFields: ["ProjectCode", "ProjectName"],
      }),
    );
  });
});
