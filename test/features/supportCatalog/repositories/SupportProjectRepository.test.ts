import SupportProjectRepository from "../../../../src/features/supportCatalog/repositories/SupportProjectRepository";

describe("SupportProjectRepository - Unit Tests", () => {
  let repository: SupportProjectRepository;
  let mockContext: any;

  beforeEach(() => {
    mockContext = {
      pageContext: {
        web: {
          absoluteUrl: "https://contoso.sharepoint.com/sites/tss",
        },
      },
      spHttpClient: {
        get: jest.fn(),
        post: jest.fn(),
      },
    };
    repository = new SupportProjectRepository(mockContext);
  });

  it("fetches projects and maps the default SLA lookup", async () => {
    jest.spyOn(repository, "getAllItems").mockImplementation(async (listTitle: string) => {
      if (listTitle.includes("SLA") || listTitle.includes("Sla")) {
        return [{ Id: 1, Title: "SLA Vàng 4h" }];
      }
      if (listTitle.includes("Team")) {
        return [{ Id: 2, TeamName: "NOC Miền Bắc" }];
      }
      return [
        {
          Id: 50,
          ProjectCode: "PRJ-2026-TEST",
          ProjectName: "Dự án Thử nghiệm",
          CustomerId: { Title: "Tập đoàn VNPT" },
          Region: "Bắc",
          SlaDefinitionId: { Id: 1, Title: "SLA Vàng 4h" },
          SupportTeamId: { Id: 2, TeamName: "NOC Miền Bắc" },
          Status: "Active",
        },
      ];
    });

    const projects = await repository.getAll();

    expect(projects).toHaveLength(1);
    expect(projects[0].id).toBe(50);
    expect(projects[0].code).toBe("PRJ-2026-TEST");
    expect(projects[0].customerName).toBe("Tập đoàn VNPT");
    expect(projects[0].slaDefinitionId).toBe(1);
    expect(projects[0].slaDefinitionLabel).toBe("SLA Vàng 4h");
  });

  it("selects and expands the default SLA lookup", async () => {
    const getAllItems = jest.spyOn(repository, "getAllItems").mockResolvedValue([]);

    await repository.getAll();

    expect(getAllItems).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        select: expect.arrayContaining([
          "SlaDefinitionId/Id",
          "SlaDefinitionId/SlaCode",
        ]),
        expand: expect.arrayContaining(["SlaDefinitionId"]),
      }),
    );
  });

  it("finds project by ID", async () => {
    const getItemById = jest.spyOn(repository, "getItemById").mockResolvedValue(
      { Id: 20, ProjectCode: "P-20", Status: "Active" },
    );
    const getAllItems = jest.spyOn(repository, "getAllItems");

    const project = await repository.getById(20);
    expect(project).toBeDefined();
    expect(project?.id).toBe(20);
    expect(getItemById).toHaveBeenCalledWith(
      expect.any(String),
      20,
      expect.objectContaining({
        select: expect.arrayContaining(["Id", "ProjectCode", "DeviceId/Id"]),
        expand: expect.arrayContaining(["CustomerId", "DeviceId"]),
      }),
    );
    expect(getAllItems).not.toHaveBeenCalled();
  });

  it("derives metrics from the complete dataset instead of SharePoint ItemCount", async () => {
    const getAllItems = jest.spyOn(repository, "getAllItems").mockResolvedValue([
      { Id: 1, CustomerWarning: "ACTIVE" },
      { Id: 2, CustomerWarning: "EXPIRED" },
      { Id: 3, CustomerWarning: "Chưa bắt đầu" },
    ]);

    await expect(repository.getProjectMetrics()).resolves.toEqual({
      totalCount: 3,
      activeCount: 1,
      inactiveCount: 1,
      expiredCount: 1,
    });
    expect(getAllItems).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        select: ["Id", "ServiceStartDate", "ServiceEndDate", "CustomerWarning", "IsActive"],
        top: 4999,
      }),
    );
  });

  it("checks for a non-expired active Project with a bounded Customer lookup query", async () => {
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({ items: [{ Id: 10 }] });

    await expect(repository.hasActiveForCustomer(5)).resolves.toBe(true);
    expect(getItems).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
      select: ["Id"],
      filter: expect.stringContaining("CustomerIdId eq 5 and IsActive eq 1"),
      top: 1,
    }));
  });

  it("uses the loaded ETag for a conditional Project MERGE", async () => {
    jest.spyOn(repository, "ensureListItemEntityType").mockResolvedValue("SP.Data.TSS_x005f_ProjectsListItem");
    mockContext.spHttpClient.post.mockResolvedValue({ ok: true, status: 204, text: jest.fn().mockResolvedValue("") });

    await (repository as any).updateWithEtag("TSS_Projects", 12, { IsActive: false }, 'W/"4"');

    expect(mockContext.spHttpClient.post).toHaveBeenCalledWith(
      expect.stringContaining("items(12)"),
      expect.anything(),
      expect.objectContaining({
        headers: expect.objectContaining({ "IF-MATCH": 'W/"4"', "X-HTTP-Method": "MERGE" }),
      }),
    );
  });

  it("maps SharePoint 412 to a refresh-and-retry conflict", async () => {
    jest.spyOn(repository, "ensureListItemEntityType").mockResolvedValue("SP.Data.TSS_x005f_ProjectsListItem");
    mockContext.spHttpClient.post.mockResolvedValue({ ok: false, status: 412, text: jest.fn().mockResolvedValue("") });

    await expect((repository as any).updateWithEtag("TSS_Projects", 12, {}, 'W/"3"'))
      .rejects.toThrow("Dự án đã được người khác cập nhật");
  });

  it("uses the complete dataset for total count", async () => {
    const getAllItems = jest.spyOn(repository, "getAllItems").mockResolvedValue([
      { Id: 1 },
      { Id: 2 },
      { Id: 3 },
    ]);

    await expect(repository.getTotalCount()).resolves.toBe(3);
    expect(getAllItems).toHaveBeenCalledWith(
      expect.any(String),
      { select: ["Id"], top: 4999 },
    );
  });

});
