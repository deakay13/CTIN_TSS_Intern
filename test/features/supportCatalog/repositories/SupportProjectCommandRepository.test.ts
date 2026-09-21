import { SupportProjectCommandRepository } from "../../../../src/features/supportCatalog/repositories/SupportProjectCommandRepository";

describe("SupportProjectCommandRepository", () => {
  const draft = {
    code: "PRJ-42",
    projectName: "Dự án 42",
    customerName: "9",
    owningRegion: "Central" as const,
    customerServiceStartAt: new Date("2026-01-03T00:00:00.000Z"),
    customerServiceEndAt: new Date("2027-05-27T00:00:00.000Z"),
    slaDefinitionId: 3,
    isActive: true,
    administrativeIsActive: true,
    etag: 'W/"3"',
    status: "Active",
  };

  const setup = () => {
    const repo = {
      addItem: jest.fn(),
      updateItem: jest.fn().mockResolvedValue(undefined),
      getItemById: jest.fn()
        .mockResolvedValueOnce({
          Id: 42,
          ProjectCode: "PRJ-42",
          CustomerIdId: 9,
          SlaDefinitionIdId: 3,
          SupportTeamIdId: 7,
        })
        .mockResolvedValueOnce({
          Id: 42,
          ProjectCode: "PRJ-42",
          ProjectName: "Dự án 42",
          CustomerId: { Id: 9, CustomerName: "Đạt INTERN", CustomerCode: "DAT" },
          SlaDefinitionId: { Id: 3, Title: "SLA-03" },
          SupportTeamId: { Id: 7, TeamName: "Network Support Nam (T003)" },
          Region: "Trung",
          ServiceStartDate: "2026-01-03T00:00:00.000Z",
          ServiceEndDate: "2027-05-27T00:00:00.000Z",
          Status: "Active",
        }),
      getAllItems: jest.fn((listTitle: string) => {
        if (listTitle.includes("Customers")) {
          return Promise.resolve([{ Id: 9, CustomerCode: "DAT", CustomerName: "Đạt INTERN" }]);
        }
        if (listTitle.includes("SLA")) {
          return Promise.resolve([{ Id: 3, Title: "SLA-03" }]);
        }
        return Promise.resolve([{ Id: 7, TeamName: "Network Support Nam (T003)" }]);
      }),
    };

    const conditionalUpdate = jest.fn().mockResolvedValue(undefined);
    return { repo, conditionalUpdate, commandRepository: new SupportProjectCommandRepository(repo as any, conditionalUpdate) };
  };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("logs JSON diagnostics with the full table projection after an update", async () => {
    const { commandRepository, conditionalUpdate } = setup();
    const consoleSpy = jest.spyOn(console, "info").mockImplementation();

    const saved = await commandRepository.update(42, draft);

    expect(saved).toEqual(expect.objectContaining({
      customerName: "Đạt INTERN",
      slaDefinitionId: 3,
      slaDefinitionLabel: "SLA-03",
    }));
    expect(conditionalUpdate).toHaveBeenCalledWith(
      expect.any(String),
      42,
      expect.objectContaining({ IsActive: true }),
      'W/"3"',
    );

    expect(consoleSpy).toHaveBeenCalledWith(
      "[SupportProjectUpdateDiagnostics]",
      expect.any(String),
    );

    const [, serialized] = consoleSpy.mock.calls[0];
    expect(JSON.parse(serialized)).toEqual(expect.objectContaining({
      projectId: 42,
      formDraft: expect.objectContaining({ customerName: "9" }),
      sharePointPayload: expect.objectContaining({ CustomerIdId: 9 }),
      readBackRaw: expect.objectContaining({ CustomerIdId: 9 }),
      tableRow: expect.objectContaining({ customerName: "Đạt INTERN" }),
      mismatches: expect.arrayContaining([
        expect.objectContaining({ field: "customerName" }),
      ]),
    }));

  });

  it("writes DeviceId as a LookupMulti results payload when creating a project", async () => {
    const { repo, commandRepository } = setup();
    repo.addItem = jest.fn().mockResolvedValue({ Id: 42 });
    repo.getItemById.mockReset().mockResolvedValue({
      Id: 42,
      ProjectCode: "PRJ-42",
      CustomerId: { Id: 9, CustomerName: "Đạt INTERN", CustomerCode: "DAT" },
      DeviceId: [{ Id: 21, DeviceName: "Asset 21" }],
    });

    await commandRepository.create({
      ...draft,
      deviceId: 21,
    });

    expect(repo.addItem).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        CustomerIdId: 9,
        DeviceIdId: { results: [21] },
        Region: "Miền Trung",
        SlaDefinitionIdId: 3,
      }),
    );
  });

  it("writes every selected device to the LookupMulti payload", async () => {
    const { repo, commandRepository } = setup();
    repo.addItem = jest.fn().mockResolvedValue({ Id: 42 });
    repo.getItemById.mockReset().mockResolvedValue({
      Id: 42,
      ProjectCode: "PRJ-42",
      CustomerId: { Id: 9, CustomerName: "Đạt INTERN", CustomerCode: "DAT" },
    });

    await commandRepository.create({
      ...draft,
      deviceIds: [21, 22],
    });

    expect(repo.addItem).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ DeviceIdId: { results: [21, 22] } }),
    );
  });

  it("rejects an update without a SharePoint ETag", async () => {
    const { commandRepository, conditionalUpdate } = setup();

    await expect(commandRepository.update(42, { ...draft, etag: undefined }))
      .rejects.toThrow("Dữ liệu Dự án chưa có phiên bản cập nhật.");
    expect(conditionalUpdate).not.toHaveBeenCalled();
  });

  it("resolves an imported PO code to the SharePoint lookup ID", async () => {
    const { repo, commandRepository } = setup();
    repo.addItem = jest.fn().mockResolvedValue({ Id: 42 });
    repo.getItemById.mockReset().mockResolvedValue({ Id: 42, ProjectCode: "PRJ-42" });
    repo.getAllItems.mockImplementation((listTitle: string) => {
      if (listTitle.includes("Customers")) {
        return Promise.resolve([{ Id: 9, CustomerCode: "DAT", CustomerName: "Đạt INTERN" }]);
      }
      if (listTitle.includes("ProjectPos")) {
        return Promise.resolve([{ Id: 15, POCode: "PO-015", POName: "PO thiết bị" }]);
      }
      return Promise.resolve([]);
    });

    await commandRepository.create({
      ...draft,
      poCode: "PO-015",
    });

    expect(repo.addItem).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ POIdId: { results: [15] } }),
    );
  });

  it("writes every selected PO to the LookupMulti payload", async () => {
    const { repo, commandRepository } = setup();
    repo.addItem = jest.fn().mockResolvedValue({ Id: 42 });
    repo.getItemById.mockReset().mockResolvedValue({ Id: 42, ProjectCode: "PRJ-42" });

    await commandRepository.create({
      ...draft,
      poIds: [15, 16, 15],
    });

    expect(repo.addItem).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ POIdId: { results: [15, 16] } }),
    );
  });

  it("clears the PO LookupMulti payload when all PO selections are removed", async () => {
    const { repo, commandRepository } = setup();
    repo.addItem = jest.fn().mockResolvedValue({ Id: 42 });
    repo.getItemById.mockReset().mockResolvedValue({ Id: 42, ProjectCode: "PRJ-42" });

    await commandRepository.create({
      ...draft,
      poIds: [],
    });

    expect(repo.addItem).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ POIdId: { results: [] } }),
    );
  });

  it("does not silently drop a PO that cannot be resolved", async () => {
    const { repo, commandRepository } = setup();
    repo.addItem = jest.fn().mockResolvedValue({ Id: 42 });
    repo.getItemById.mockReset().mockResolvedValue({ Id: 42, ProjectCode: "PRJ-42" });
    repo.getAllItems.mockResolvedValue([]);

    await expect(commandRepository.create({
      ...draft,
      poCode: "PO-KHONG-TON-TAI",
    })).rejects.toThrow("Đơn hàng (PO) \"PO-KHONG-TON-TAI\" chưa có");
    expect(repo.addItem).not.toHaveBeenCalled();
  });

  it("writes an empty LookupMulti payload for a license or software project", async () => {
    const { repo, commandRepository } = setup();
    repo.addItem = jest.fn().mockResolvedValue({ Id: 42 });
    repo.getItemById.mockReset().mockResolvedValue({ Id: 42, ProjectCode: "PRJ-42" });

    await commandRepository.create({
      ...draft,
      deviceIds: [],
    });

    expect(repo.addItem).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ DeviceIdId: { results: [] } }),
    );
  });

  it("does not write deprecated project-level vendor or vendor-support fields", async () => {
    const { repo, commandRepository } = setup();
    repo.addItem = jest.fn().mockResolvedValue({ Id: 42 });
    repo.getItemById.mockReset().mockResolvedValue({ Id: 42, ProjectCode: "PRJ-42" });

    await commandRepository.create({
      ...draft,
      vendorId: 2,
      vendorServiceStartAt: new Date("2026-01-03T00:00:00.000Z"),
      vendorServiceEndAt: new Date("2027-05-27T00:00:00.000Z"),
      vendorWarning: "WARNING",
    });

    const payload = repo.addItem.mock.calls[0][1];
    expect(payload).not.toHaveProperty("VendorIdId");
    expect(payload).not.toHaveProperty("SupStartDate");
    expect(payload).not.toHaveProperty("SupEndDate");
    expect(payload).not.toHaveProperty("VendorWarning");
  });

  it("clears the optional default SLA lookup when it is removed", async () => {
    const { repo, commandRepository } = setup();
    repo.addItem = jest.fn().mockResolvedValue({ Id: 42 });
    repo.getItemById.mockReset().mockResolvedValue({ Id: 42, ProjectCode: "PRJ-42" });

    await commandRepository.create({
      ...draft,
      slaDefinitionId: undefined,
    });

    expect(repo.addItem).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ SlaDefinitionIdId: null }),
    );
  });

  it("logs no mismatches when the post-save readback already has the table projection", async () => {
    const { repo, commandRepository } = setup();
    const fullProject = {
      Id: 42,
      ProjectCode: "PRJ-42",
      ProjectName: "Dự án 42",
      CustomerId: { Id: 9, CustomerName: "Đạt INTERN", CustomerCode: "DAT" },
      SlaDefinitionId: { Id: 3, Title: "SLA-03" },
      SupportTeamId: { Id: 7, TeamName: "Network Support Nam (T003)" },
      Region: "Trung",
      ServiceStartDate: "2026-01-03T00:00:00.000Z",
      ServiceEndDate: "2027-05-27T00:00:00.000Z",
      Status: "Active",
    };
    repo.getItemById.mockReset().mockResolvedValue(fullProject);
    const consoleSpy = jest.spyOn(console, "info").mockImplementation();

    await commandRepository.update(42, draft);

    const [, serialized] = consoleSpy.mock.calls[0];
    expect(JSON.parse(serialized).mismatches).toEqual([]);

  });

  it("returns the default readback when the full projection cannot be loaded", async () => {
    const { repo, commandRepository } = setup();
    repo.getItemById.mockReset()
      .mockResolvedValueOnce({ Id: 42, ProjectCode: "PRJ-42", CustomerIdId: 9 })
      .mockRejectedValueOnce(new Error("projection unavailable"));
    jest.spyOn(console, "warn").mockImplementation();

    await expect(commandRepository.update(42, draft)).resolves.toEqual(
      expect.objectContaining({ customerName: "Khách hàng #9" }),
    );
  });
});
