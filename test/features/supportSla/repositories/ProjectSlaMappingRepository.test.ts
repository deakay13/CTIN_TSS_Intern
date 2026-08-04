import {
  ProjectSlaMappingRepository,
  type ISlaProjectSlaMapping,
} from "@features/supportSla";

const mapping: ISlaProjectSlaMapping = {
  id: 0,
  projectId: 8,
  severity: "High",
  slaDefinitionId: 21,
  priority: 100,
  effectiveFrom: "2026-07-30",
  isDefault: false,
};

describe("ProjectSlaMappingRepository", () => {
  it("loads only active projects for the SLA mapping selector", async () => {
    const repository = new ProjectSlaMappingRepository({} as never);
    jest.spyOn(repository, "getAllItems").mockResolvedValue([
      { Id: 8, ProjectCode: "PRJ-08", ProjectName: "Triển khai A", Status: "Đang áp dụng" },
      { Id: 9, ProjectCode: "PRJ-09", ProjectName: "Ngừng", Status: "Ngừng áp dụng" },
    ]);

    await expect(repository.getProjectOptions()).resolves.toEqual([
      { id: 8, code: "PRJ-08", name: "Triển khai A" },
    ]);
  });

  it("maps verified project, severity and SLA lookups", async () => {
    const repository = new ProjectSlaMappingRepository({} as never);
    jest.spyOn(repository, "getItemById").mockResolvedValue({ Id: 8 });
    jest.spyOn(repository, "getAllItems").mockResolvedValue([{
      Id: 5,
      ProjectId: { Id: 8 },
      SeverityId: { Id: 3, Level: "High" },
      SlaDefinitionId: { Id: 21 },
    }]);

    const result = await repository.getAll();

    expect(result[0]).toEqual(expect.objectContaining({
      id: 5,
      projectId: 8,
      severity: "High",
      slaDefinitionId: 21,
    }));
  });

  it("maps Major from the shared severity catalog", async () => {
    const repository = new ProjectSlaMappingRepository({} as never);
    jest.spyOn(repository, "getAllItems").mockResolvedValue([{
      Id: 6,
      ProjectId: { Id: 8 },
      SeverityId: { Id: 4, Level: "Major", SeverityCode: "SVRT-04" },
      SlaDefinitionId: { Id: 22 },
    }]);

    await expect(repository.getAll()).resolves.toEqual([
      expect.objectContaining({ severity: "Major" }),
    ]);
  });

  it("resolves severity before adding a mapping", async () => {
    const repository = new ProjectSlaMappingRepository({} as never);
    jest.spyOn(repository, "getItemById").mockResolvedValue({ Id: 8 });
    jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [{ Id: 3, Level: "High" }],
    });
    const addItem = jest.spyOn(repository, "addItem")
      .mockResolvedValue({ Id: 6 });

    const result = await repository.save(mapping);

    expect(addItem).toHaveBeenCalledWith("TSS_ProjectSLAMappings", {
      ProjectIdId: 8,
      SeverityIdId: 3,
      SlaDefinitionIdId: 21,
    });
    expect(result.id).toBe(6);
  });
});
