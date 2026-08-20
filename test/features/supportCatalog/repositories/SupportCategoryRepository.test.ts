import SupportCategoryRepository from "../../../../src/features/supportCatalog/repositories/SupportCategoryRepository";

describe("SupportCategoryRepository - Unit Tests", () => {
  let repository: SupportCategoryRepository;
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
    repository = new SupportCategoryRepository(mockContext);
  });

  it("fetches categories and maps fields properly", async () => {
    jest.spyOn(repository, "getAllItems").mockResolvedValue([
      {
        Id: 10,
        CustomerCode: "CUST-001",
        CustomerName: "Viettel Telecom",
        CustomerPhone: "0988123456",
        CustomerEmail: "contact@viettel.vn",
        Region: "Miền Nam",
        ServiceGroup: "Warranty",
        IsActive: true,
      },
    ]);

    const categories = await repository.getAll();

    expect(categories).toHaveLength(1);
    expect(categories[0].id).toBe(10);
    expect(categories[0].code).toBe("CUST-001");
    expect(categories[0].name).toBe("Viettel Telecom");
    expect(categories[0].region).toBe("Miền Nam");
    expect(categories[0].serviceGroup).toBe("Warranty");
    expect(categories[0].isActive).toBe(true);
  });

  it("loads one customer page and preserves SharePoint's nextLink", async () => {
    jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [{
        Id: 10,
        CustomerCode: "CUST-001",
        CustomerName: "Viettel Telecom",
        IsActive: true,
      }],
      nextLink: "https://contoso.sharepoint.com/page-2",
    });

    const page = await repository.getPage({
      pageSize: 25,
      keyword: "Viettel",
      region: "Miền Nam",
      isActive: true,
    });

    expect(page.items.map((item) => item.code)).toEqual(["CUST-001"]);
    expect(page.nextLink).toBe("https://contoso.sharepoint.com/page-2");
    expect(repository.getItems).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        top: 25,
        keyword: "Viettel",
        filter: "Region eq 'Miền Nam' and IsActive eq 1",
      }),
    );
  });

  it("uses SharePoint's continuation URL without rebuilding filters", async () => {
    jest.spyOn(repository, "getItemsByUrl").mockResolvedValue({
      items: [{ Id: 11, CustomerCode: "CUST-002", CustomerName: "VNPT" }],
      nextLink: undefined,
    });

    const page = await repository.getPage({
      pageSize: 10,
      nextLink: "https://contoso.sharepoint.com/page-2",
      keyword: "ignored-on-continuation",
    });

    expect(page.items.map((item) => item.code)).toEqual(["CUST-002"]);
    expect(repository.getItemsByUrl).toHaveBeenCalledWith(
      "https://contoso.sharepoint.com/page-2",
    );
  });

  it("creates new category sending correct payload", async () => {
    const mockCreated = {
      Id: 12,
      CustomerCode: "CUST-NEW",
      CustomerName: "Khách hàng Mới",
      Region: "Toàn quốc",
      ServiceGroup: "Warranty",
      IsActive: true,
    };

    jest.spyOn(repository, "addItem").mockResolvedValue(mockCreated);
    jest.spyOn(repository, "getItemById").mockResolvedValue(mockCreated);

    const draft = {
      code: "CUST-NEW",
      name: "Khách hàng Mới",
      region: "Toàn quốc",
      serviceGroup: "Warranty",
      isActive: true,
    };

    const category = await repository.create(draft);

    expect(category.id).toBe(12);
    expect(category.code).toBe("CUST-NEW");
    expect(repository.addItem).toHaveBeenCalled();
  });

  it("translates a SharePoint CustomerEmail duplicate response", async () => {
    jest.spyOn(repository, "addItem").mockRejectedValue(
      new Error("Mã lỗi 500. SPDuplicateValuesFoundException CustomerEmail"),
    );

    await expect(repository.create({
      code: "CUST-NEW",
      name: "Khách hàng Mới",
      email: "minhnv@ctin.vn",
      region: "Toàn quốc",
      serviceGroup: "Hỗ trợ",
      isActive: true,
    })).rejects.toThrow('Email "minhnv@ctin.vn" đã được sử dụng cho một khách hàng khác. Vui lòng nhập email khác.');
  });

  it("translates a duplicate email response when updating", async () => {
    jest.spyOn(repository, "updateItem").mockRejectedValue(
      new Error("Mã lỗi 500. SPDuplicateValuesFoundException CustomerEmail"),
    );

    await expect(repository.update(12, {
      code: "CUST-NEW",
      name: "Khách hàng Mới",
      email: "minhnv@ctin.vn",
      region: "Toàn quốc",
      serviceGroup: "Hỗ trợ",
      isActive: true,
    })).rejects.toThrow('Email "minhnv@ctin.vn" đã được sử dụng cho một khách hàng khác. Vui lòng nhập email khác.');
  });

  it("preserves an unrelated SharePoint write error", async () => {
    jest.spyOn(repository, "addItem").mockRejectedValue(
      new Error("Mã lỗi 403. Access denied"),
    );

    await expect(repository.create({
      code: "CUST-NEW",
      name: "Khách hàng Mới",
      email: "new@ctin.vn",
      region: "Toàn quốc",
      serviceGroup: "Hỗ trợ",
      isActive: true,
    })).rejects.toThrow("Mã lỗi 403. Access denied");
  });
});
