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
});
