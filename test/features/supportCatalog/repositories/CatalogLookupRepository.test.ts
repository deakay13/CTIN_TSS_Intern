/**
 * @jest-environment node
 */
import CommonLookupRepository from "@features/supportCatalog/repositories/CommonLookupRepository";
import ProjectLookupRepository from "@features/supportCatalog/repositories/ProjectLookupRepository";
import ProjectDeviceLookupRepository from "@features/supportCatalog/repositories/ProjectDeviceLookupRepository";

describe("CommonLookupRepository.getVendorOptions", () => {
  it("filters invalid/inactive vendor rows and normalizes the option identity", async () => {
    const repository = Object.create(CommonLookupRepository.prototype) as CommonLookupRepository;
    const getAllItems = jest.fn().mockResolvedValue([
      { Id: "3", VendorID: "V001", VendorName: "Cisco", IsActive: true },
      { Id: 3, VendorID: "V001", VendorName: "Cisco duplicate", IsActive: true },
      { Id: 0, VendorID: "V000", VendorName: "Invalid ID", IsActive: true },
      { Id: 4, VendorID: "V004", VendorName: "Inactive", IsActive: "Inactive" },
      { Id: 5, VendorID: "", VendorName: "", IsActive: true },
    ]);
    (repository as any).getAllItems = getAllItems;

    await expect(repository.getVendorOptions()).resolves.toEqual([
      {
        value: "3",
        label: "Cisco (V001)",
        id: 3,
        vendorName: "Cisco",
        vendorCode: "V001",
        vendorID: "V001",
      },
    ]);
    expect(getAllItems).toHaveBeenCalledWith("TSS_Vendor");
  });
});

describe("CatalogLookupRepository.getSlaOptions", () => {
  it("returns SharePoint IDs for published SLA definitions that are currently effective", async () => {
    const repository = Object.create(CommonLookupRepository.prototype) as CommonLookupRepository;
    const getAllItems = jest.fn().mockResolvedValue([
      {
        Id: 7,
        SlaCode: "SLA-GOLD",
        Title: "SLA Vàng",
        Status: "Published",
        EffectiveFrom: "2020-01-01T00:00:00.000Z",
        EffectiveTo: "2099-12-31T23:59:59.000Z",
      },
      {
        Id: 8,
        SlaCode: "SLA-DRAFT",
        Title: "SLA nháp",
        Status: "Draft",
      },
      {
        Id: 9,
        SlaCode: "SLA-EXPIRED",
        Title: "SLA hết hạn",
        Status: "Published",
        EffectiveTo: "2020-01-01T00:00:00.000Z",
      },
    ]);
    (repository as any).getAllItems = getAllItems;

    await expect(repository.getSlaOptions()).resolves.toEqual([
      { value: "7", label: "SLA-GOLD - SLA Vàng" },
    ]);
    expect(getAllItems).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        select: ["Id", "Title", "SlaCode", "Status", "EffectiveFrom", "EffectiveTo"],
      }),
    );
  });
});

describe("CatalogLookupRepository.getProjectOptions", () => {
  it("expands the CustomerId lookup with its configured CustomerCode field", async () => {
    const repository = Object.create(ProjectLookupRepository.prototype) as ProjectLookupRepository;
    const getAllItems = jest.fn().mockResolvedValue([
      {
        Id: 24,
        ProjectCode: "DA-MBF-01",
        ProjectName: "Triển khai MBF",
        CustomerId: { Id: 12, CustomerCode: "MBF" },
      },
    ]);
    (repository as any).getAllItems = getAllItems;

    const options = await repository.getProjectOptions();

    expect(getAllItems).toHaveBeenCalledWith(
      "TSS_Projects",
      expect.objectContaining({
        select: expect.arrayContaining(["CustomerId/Id", "CustomerId/CustomerCode"]),
        expand: ["CustomerId"],
      }),
    );
    expect(getAllItems.mock.calls[0][1].select).not.toContain("Status");
    expect(options).toEqual([
      expect.objectContaining({
        value: "DA-MBF-01",
        customerId: 12,
        customerCode: "MBF",
      }),
    ]);
  });

  it("logs SharePoint query errors as structured JSON without list data", async () => {
    const repository = Object.create(ProjectLookupRepository.prototype) as ProjectLookupRepository;
    (repository as any).getAllItems = jest.fn().mockRejectedValue(new Error(
      "Không thể tải dữ liệu danh sách. Mã lỗi 400. {\"error\":{\"code\":\"-1\",\"message\":\"Cột Status không tồn tại.\"}}",
    ));
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);

    try {
      await expect(repository.getProjectOptions()).resolves.toEqual([]);
      expect(JSON.parse(String(consoleError.mock.calls[0][0]))).toEqual(expect.objectContaining({
        event: "TSS_PROJECT_OPTIONS_LOAD_FAILED",
        listTitle: "TSS_Projects",
        select: expect.arrayContaining(["CustomerId/CustomerCode"]),
        expand: ["CustomerId"],
        sharePointError: {
          error: expect.objectContaining({ code: "-1" }),
        },
      }));
    } finally {
      consoleError.mockRestore();
    }
  });
});

describe("CatalogLookupRepository.getProjectDeviceOptions", () => {
  const createRepository = (): ProjectDeviceLookupRepository => {
    const repository = Object.create(ProjectDeviceLookupRepository.prototype) as ProjectDeviceLookupRepository;
    (repository as any).cache = new Map();
    return repository;
  };

  it("loads only a project's linked devices and returns them in option pages", async () => {
    const repository = createRepository();
    const devices = Array.from({ length: 51 }, (_, index) => ({
      Id: index + 1,
      DeviceCode: `TB-${String(index + 1).padStart(3, "0")}`,
      DeviceName: `Thiết bị ${index + 1}`,
      SerialNumberNormalized: `SN-${String(index + 1).padStart(3, "0")}`,
    }));
    const getItemById = jest.fn().mockResolvedValue({
      DeviceId: { results: devices.map(({ Id }) => ({ Id })) },
    });
    const getItems = jest.fn().mockImplementation((_listTitle, query) => {
      const requestedIds = Array.from(String(query.filter).matchAll(/Id eq (\d+)/g))
        .map((match) => Number(match[1]));
      return Promise.resolve({ items: devices.filter((device) => requestedIds.includes(device.Id)) });
    });
    (repository as any).getItemById = getItemById;
    (repository as any).getItems = getItems;

    const firstPage = await repository.getProjectDeviceOptions(24, "");
    const secondPage = await repository.getProjectDeviceOptions(24, "", firstPage.nextLink);

    expect(getItemById).toHaveBeenCalledTimes(1);
    expect(getItemById).toHaveBeenCalledWith(
      "TSS_Projects",
      24,
      expect.objectContaining({
        select: expect.arrayContaining(["Id", "ProjectCode", "ProjectName", "DeviceId/Id"]),
        expand: ["DeviceId"],
      }),
    );
    expect(getItems).toHaveBeenCalledTimes(2);
    expect(getItems).toHaveBeenNthCalledWith(
      1,
      "TSS_Devices",
      expect.objectContaining({
        select: ["Id", "DeviceCode", "DeviceName", "SerialNumberNormalized"],
        top: 50,
      }),
    );
    expect(firstPage.options).toHaveLength(50);
    expect(firstPage.options[0]).toEqual(expect.objectContaining({
      value: "1",
      label: "TB-001 - Thiết bị 1",
      serial: "SN-001",
    }));
    expect(firstPage.nextLink).toBe("50");
    expect(secondPage.options).toEqual([expect.objectContaining({ value: "51" })]);
    expect(secondPage.nextLink).toBeUndefined();
  });

  it("searches the selected project's device code, name, and serial without accents", async () => {
    const repository = createRepository();
    const devices = [
      { Id: 1, DeviceCode: "TB-001", DeviceName: "Máy chủ chính", SerialNumberNormalized: "FOX001" },
      { Id: 2, DeviceCode: "TB-002", DeviceName: "Thiết bị mạng", SerialNumberNormalized: "NET002" },
    ];
    (repository as any).getItemById = jest.fn().mockResolvedValue({
      DeviceId: {
        results: devices.map(({ Id }) => ({ Id })),
      },
    });
    (repository as any).getItems = jest.fn().mockResolvedValue({ items: devices });

    const byName = await repository.getProjectDeviceOptions(24, "may chu");
    const bySerial = await repository.getProjectDeviceOptions(24, "net002");

    expect(byName.options).toEqual([expect.objectContaining({ value: "1" })]);
    expect(bySerial.options).toEqual([expect.objectContaining({ value: "2" })]);
  });

  it("records a structured diagnostic when the detail page fails", async () => {
    const repository = createRepository();
    (repository as any).getItemById = jest.fn().mockResolvedValue({
      DeviceId: { results: [{ Id: 1 }] },
    });
    (repository as any).getItems = jest.fn().mockRejectedValue(new Error(
      "Không thể tải dữ liệu danh sách. Mã lỗi 500. {\"error\":{\"code\":\"-1\",\"message\":\"Lỗi SharePoint\"}}",
    ));
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);

    try {
      await expect(repository.getProjectDeviceOptions(24, "")).rejects.toThrow("Mã lỗi 500");
      expect(JSON.parse(String(consoleError.mock.calls[0][0]))).toEqual(expect.objectContaining({
        event: "TSS_PROJECT_DEVICE_OPTIONS_LOAD_FAILED",
        projectId: 24,
        stage: "device_details",
        requestedDeviceCount: 1,
        sharePointError: {
          error: expect.objectContaining({ code: "-1" }),
        },
      }));
    } finally {
      consoleError.mockRestore();
    }
  });

  it("resolves import serial numbers in bounded indexed batches", async () => {
    const repository = createRepository();
    const getItems = jest.fn().mockResolvedValue({
      items: [
        { Id: 7, SerialNumberNormalized: "SN-007" },
        { Id: 9, SerialNumberNormalized: "SN-009" },
      ],
    });
    (repository as any).getItems = getItems;

    const devices = await repository.findDeviceIdsBySerialNumbers(["SN-007", "SN-009", "SN-007"]);

    expect(getItems).toHaveBeenCalledWith(
      "TSS_Devices",
      expect.objectContaining({
        select: ["Id", "SerialNumberNormalized"],
        filter: "(SerialNumberNormalized eq 'SN-007' or SerialNumberNormalized eq 'SN-009')",
        top: 2,
      }),
    );
    expect(devices).toEqual([
      { id: 7, serialNumber: "SN-007" },
      { id: 9, serialNumber: "SN-009" },
    ]);
  });

  it("loads full asset records only for devices linked to the selected Project", async () => {
    const repository = createRepository();
    (repository as any).getItemById = jest.fn().mockResolvedValue({
      ProjectCode: "DA-024",
      ProjectName: "Dự án Hai Mươi Bốn",
      DeviceId: { results: [{ Id: 7 }, { Id: 9 }] },
    });
    const getItems = jest.fn().mockResolvedValue({
      items: [
        {
          Id: 7,
          DeviceCode: "TB-007",
          DeviceName: "Thiết bị Bảy",
          VendorId: { Id: 2, VendorName: "Cisco" },
          Status: "Operating",
        },
        {
          Id: 9,
          DeviceCode: "TB-009",
          DeviceName: "Thiết bị Chín",
          VendorId: { Id: 3, VendorName: "Juniper" },
          Status: "Operating",
        },
      ],
    });
    (repository as any).getItems = getItems;

    const assets = await repository.getProjectAssets(24);

    expect(getItems).toHaveBeenCalledWith(
      "TSS_Devices",
      expect.objectContaining({
        filter: "(Id eq 7 or Id eq 9)",
        top: 2,
        expand: ["VendorId"],
      }),
    );
    expect(assets).toEqual([
      expect.objectContaining({
        id: 7,
        supportProjectId: 24,
        projectCode: "DA-024",
        projectName: "Dự án Hai Mươi Bốn",
      }),
      expect.objectContaining({
        id: 9,
        supportProjectId: 24,
        projectCode: "DA-024",
        projectName: "Dự án Hai Mươi Bốn",
      }),
    ]);
  });

  it("loads and caches the minimal project-to-device projection for visible device links", async () => {
    const repository = createRepository();
    const getAllItems = jest.fn().mockResolvedValue([
      {
        Id: 24,
        ProjectCode: "DA-024",
        ProjectName: "Dự án Hai Mươi Bốn",
        CustomerId: { Id: 9, CustomerCode: "KH-009", Title: "Khách hàng Chín" },
        DeviceId: { results: [{ Id: 7 }, { Id: 9 }] },
      },
    ]);
    (repository as any).getAllItems = getAllItems;

    const projects = await repository.getProjectsByDeviceIds([7, 9]);

    expect(getAllItems).toHaveBeenCalledWith(
      "TSS_Projects",
      expect.objectContaining({
        select: expect.arrayContaining(["DeviceId/Id", "CustomerId/Id"]),
        expand: ["CustomerId", "DeviceId"],
      }),
    );
    expect(projects).toEqual([
      expect.objectContaining({ id: 24, code: "DA-024", deviceIds: [7, 9] }),
    ]);
  });

  it("reloads linked devices after the project relationship cache is invalidated", async () => {
    const repository = createRepository();
    const getItemById = jest.fn().mockResolvedValue({
      ProjectCode: "DA-024",
      ProjectName: "Dự án Hai Mươi Bốn",
      DeviceId: { results: [{ Id: 7 }] },
    });
    (repository as any).getItemById = getItemById;
    (repository as any).getItems = jest.fn().mockResolvedValue({
      items: [{ Id: 7, DeviceCode: "TB-007", DeviceName: "Thiết bị Bảy", Status: "Operating" }],
    });

    await repository.getProjectAssets(24);
    repository.invalidateProjectDeviceContext(24);
    await repository.getProjectAssets(24);

    expect(getItemById).toHaveBeenCalledTimes(2);
  });

  it("refreshes the reverse project link after MDM invalidates its cache", async () => {
    const repository = createRepository();
    const getAllItems = jest.fn()
      .mockResolvedValueOnce([{
        Id: 24, ProjectCode: "DA-024", ProjectName: "Dự án Hai Mươi Bốn",
        CustomerId: { Id: 9, CustomerCode: "KH-009" }, DeviceId: { results: [{ Id: 7 }] },
      }])
      .mockResolvedValueOnce([{
        Id: 24, ProjectCode: "DA-024", ProjectName: "Dự án Hai Mươi Bốn",
        CustomerId: { Id: 9, CustomerCode: "KH-009" }, DeviceId: { results: [{ Id: 7 }, { Id: 10536 }] },
      }]);
    (repository as any).getAllItems = getAllItems;

    await expect(repository.getProjectsByDeviceIds([10536])).resolves.toEqual([]);
    repository.clearCache();
    await expect(repository.getProjectsByDeviceIds([10536])).resolves.toEqual([
      expect.objectContaining({ id: 24, deviceIds: [7, 10536] }),
    ]);
    expect(getAllItems).toHaveBeenCalledTimes(2);
  });
});
