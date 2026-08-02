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
