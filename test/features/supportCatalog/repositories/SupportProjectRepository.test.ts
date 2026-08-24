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
    jest.spyOn(repository, "getAllItems").mockResolvedValue([
      { Id: 10, ProjectCode: "P-10", Status: "Active" },
      { Id: 20, ProjectCode: "P-20", Status: "Active" },
    ]);

    const project = await repository.getById(20);
    expect(project).toBeDefined();
    expect(project?.id).toBe(20);
  });

});
