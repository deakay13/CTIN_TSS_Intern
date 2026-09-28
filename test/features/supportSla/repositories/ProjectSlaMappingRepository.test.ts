import {
  ProjectSlaMappingRepository,
  type ISlaProjectSlaMapping,
} from "@features/supportSla";

const mapping: ISlaProjectSlaMapping = {
  id: 0,
  projectId: 8,
  severity: "High",
  slaDefinitionId: 21,
  priority: 10,
  effectiveFrom: "2026-07-30",
};

describe("ProjectSlaMappingRepository", () => {
  it("loads contract dates for active and expired project links", async () => {
    const repository = new ProjectSlaMappingRepository({} as never);
    jest.spyOn(repository, "getAllItems").mockResolvedValue([
      { Id: 8, ProjectCode: "PRJ-08", ProjectName: "Triển khai A", ServiceStartDate: "2026-01-01", ServiceEndDate: "2027-01-01" },
      { Id: 9, ProjectCode: "PRJ-09", ProjectName: "Ngừng", ServiceStartDate: "2025-01-01", ServiceEndDate: "2025-12-31" },
    ]);

    await expect(repository.getProjectOptions()).resolves.toEqual([
      {
        id: 8,
        code: "PRJ-08",
        name: "Triển khai A",
        serviceStartDate: "2026-01-01",
        serviceEndDate: "2027-01-01",
      },
      {
        id: 9,
        code: "PRJ-09",
        name: "Ngừng",
        serviceStartDate: "2025-01-01",
        serviceEndDate: "2025-12-31",
      },
    ]);
  });

  it("loads customer lookup fields for project filtering", async () => {
    const repository = new ProjectSlaMappingRepository({} as never);
    const getAllItems = jest.spyOn(repository, "getAllItems").mockResolvedValue([{
      Id: 8,
      ProjectCode: "PRJ-08",
      ProjectName: "Triển khai A",
      CustomerId: { Id: 52, CustomerCode: "CUS-52", CustomerName: "CTIN Hà Nội" },
      ServiceStartDate: "2026-01-01",
      ServiceEndDate: "2027-01-01",
    }]);

    await expect(repository.getProjectOptions()).resolves.toEqual([{
      id: 8,
      code: "PRJ-08",
      name: "Triển khai A",
      customerId: 52,
      customerCode: "CUS-52",
      customerName: "CTIN Hà Nội",
      serviceStartDate: "2026-01-01",
      serviceEndDate: "2027-01-01",
    }]);
    expect(getAllItems).toHaveBeenCalledWith(
      "TSS_Projects",
      expect.objectContaining({
        select: expect.arrayContaining([
          "CustomerId/Id",
          "CustomerId/CustomerCode",
          "CustomerId/CustomerName",
        ]),
        expand: ["CustomerId"],
      }),
    );
  });

  it("maps verified project, severity and SLA lookups", async () => {
    const repository = new ProjectSlaMappingRepository({} as never);
    jest.spyOn(repository, "getItemById").mockResolvedValue({ Id: 8 });
    const getAllItems = jest.spyOn(repository, "getAllItems").mockResolvedValue([{
      Id: 5,
      ProjectId: { Id: 8 },
      SeverityId: { Id: 3, Level: "High" },
      SlaDefinitionId: { Id: 21 },
      Priority: 10,
      EffectiveFrom: "2026-07-30T00:00:00Z",
      EffectiveTo: "9999-12-31T23:59:59Z",
    }]);

    const result = await repository.getAll();

    expect(result[0]).toEqual(expect.objectContaining({
      id: 5,
      projectId: 8,
      severity: "High",
      slaDefinitionId: 21,
    }));
    expect(getAllItems).toHaveBeenCalledWith(
      "TSS_ProjectSLAMappings",
      expect.objectContaining({
        select: expect.arrayContaining(["SeverityId/Id"]),
      }),
    );
  });

  it("reads the optional MDM project default SLA lookup with an expanded field", async () => {
    const repository = new ProjectSlaMappingRepository({} as never);
    const getItemById = jest.spyOn(repository, "getItemById").mockResolvedValue({
      Id: 8,
      SlaDefinitionId: { Id: 21 },
    });

    await expect(repository.getProjectDefaultSlaDefinitionId(8)).resolves.toBe(21);
    expect(getItemById).toHaveBeenCalledWith(
      "TSS_Projects",
      8,
      expect.objectContaining({
        select: ["Id", "SlaDefinitionId/Id"],
        expand: ["SlaDefinitionId"],
      }),
    );
  });

  it("reads project service dates for ticket SLA resolution", async () => {
    const repository = new ProjectSlaMappingRepository({} as never);
    const getItemById = jest.spyOn(repository, "getItemById").mockResolvedValue({
      Id: 8,
      ServiceStartDate: "2026-01-01T00:00:00Z",
      ServiceEndDate: "2026-08-24T00:00:00Z",
    });

    await expect(repository.getProjectServicePeriod(8)).resolves.toEqual({
      serviceStartDate: "2026-01-01",
      serviceEndDate: "2026-08-24",
    });
    expect(getItemById).toHaveBeenCalledWith(
      "TSS_Projects",
      8,
      { select: ["Id", "ServiceStartDate", "ServiceEndDate"] },
    );
  });

  it("maps Major from the shared severity catalog", async () => {
    const repository = new ProjectSlaMappingRepository({} as never);
    jest.spyOn(repository, "getAllItems").mockResolvedValue([{
      Id: 6,
      ProjectId: { Id: 8 },
      SeverityId: { Id: 4, Level: "Major", SeverityCode: "SVRT-04" },
      SlaDefinitionId: { Id: 22 },
      Priority: 10,
      EffectiveFrom: "2026-07-30T00:00:00Z",
      EffectiveTo: "9999-12-31T23:59:59Z",
    }]);

    await expect(repository.getAll()).resolves.toEqual([
      expect.objectContaining({ severity: "Major" }),
    ]);
  });

  it("keeps a legacy mapping effective from its Created date when dates are blank", async () => {
    const repository = new ProjectSlaMappingRepository({} as never);
    jest.spyOn(repository, "getAllItems").mockResolvedValue([{
      Id: 7,
      ProjectId: { Id: 8 },
      SeverityId: { Id: 3, Level: "High" },
      SlaDefinitionId: { Id: 21 },
      Created: "2026-07-30T00:00:00Z",
      EffectiveFrom: undefined,
      EffectiveTo: undefined,
    }]);

    await expect(repository.getAll()).resolves.toEqual([
      expect.objectContaining({
        id: 7,
        priority: 100,
        effectiveFrom: "2026-07-30",
        effectiveTo: undefined,
      }),
    ]);
  });

  it("resolves severity before adding a mapping", async () => {
    const repository = new ProjectSlaMappingRepository({} as never);
    jest.spyOn(repository, "getItemById").mockResolvedValue({ Id: 8 });
    jest.spyOn(repository, "getItems")
      .mockResolvedValueOnce({ items: [{ Id: 3, Level: "High" }] })
      .mockResolvedValueOnce({ items: [] });
    const addItem = jest.spyOn(repository, "addItem")
      .mockResolvedValue({ Id: 6 });

    const result = await repository.save(mapping);

    expect(addItem).toHaveBeenCalledWith(
      "TSS_ProjectSLAMappings",
      expect.objectContaining({
        ProjectIdId: 8,
        SeverityIdId: 3,
        SlaDefinitionIdId: 21,
        Priority: 10,
        EffectiveFrom: "2026-07-30",
        EffectiveTo: "9999-12-31T23:59:59Z",
      }),
    );
    expect(result.id).toBe(6);
  });

  it("allows a mapping for an expired project", async () => {
    const repository = new ProjectSlaMappingRepository({} as never);
    jest.spyOn(repository, "getItemById").mockResolvedValue({
      Id: 8,
      ServiceStartDate: "2026-01-01T00:00:00Z",
      ServiceEndDate: "2026-08-23T00:00:00Z",
    });
    jest.spyOn(repository, "getItems")
      .mockResolvedValueOnce({ items: [{ Id: 3, Level: "High" }] })
      .mockResolvedValueOnce({ items: [] });
    const addItem = jest.spyOn(repository, "addItem")
      .mockResolvedValue({ Id: 6 });

    await expect(repository.save({
      ...mapping,
      effectiveFrom: "2026-08-25",
    })).resolves.toEqual(expect.objectContaining({ id: 6 }));
    expect(addItem).toHaveBeenCalled();
  });

  it("still rejects a mapping outside a non-expired project period", async () => {
    const repository = new ProjectSlaMappingRepository({} as never);
    jest.spyOn(repository, "getItemById").mockResolvedValue({
      Id: 8,
      ServiceStartDate: "2026-09-01T00:00:00Z",
      ServiceEndDate: "2026-12-31T00:00:00Z",
    });
    const addItem = jest.spyOn(repository, "addItem");

    await expect(repository.save({
      ...mapping,
      effectiveFrom: "2026-07-01",
      effectiveTo: "2026-08-31",
    })).rejects.toThrow("Liên kết nằm ngoài thời hạn phục vụ của dự án.");
    expect(addItem).not.toHaveBeenCalled();
  });

});
