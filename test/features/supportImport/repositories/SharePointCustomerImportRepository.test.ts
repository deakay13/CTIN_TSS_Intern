import SharePointCustomerImportRepository from "@features/supportImport/repositories/SharePointCustomerImportRepository";

describe("SharePointCustomerImportRepository", () => {
  const createRepository = () => new SharePointCustomerImportRepository({
    spHttpClient: {},
    pageContext: { web: { absoluteUrl: "https://example.test" } },
  } as never);

  it("patches only approved changed fields and never changes code or status", async () => {
    const repository = createRepository();
    const updateItem = jest.spyOn(repository as any, "updateItem").mockResolvedValue({});

    await repository.updateCustomer(12, [
      { field: "name", label: "Tên khách hàng", oldValue: "Cũ", newValue: "Mới" },
      { field: "region", label: "Khu vực", oldValue: "Miền Bắc", newValue: "Miền Nam" },
    ]);

    expect(updateItem).toHaveBeenCalledWith(expect.any(String), 12, {
      CustomerName: "Mới",
      Title: "Mới",
      Region: "Miền Nam",
    });
    expect(updateItem.mock.calls[0][2]).not.toHaveProperty("CustomerCode");
    expect(updateItem.mock.calls[0][2]).not.toHaveProperty("IsActive");
  });

  it("creates a new customer as active using the verified SharePoint fields", async () => {
    const repository = createRepository();
    const addItem = jest.spyOn(repository as any, "addItem").mockResolvedValue({});

    await repository.createCustomer({
      code: "KH001",
      name: "Công ty Một",
      phone: "0901",
      email: "one@example.com",
      region: "Miền Bắc",
      serviceGroup: "Bảo hành",
    });

    expect(addItem).toHaveBeenCalledWith(expect.any(String), {
      Title: "Công ty Một",
      CustomerCode: "KH001",
      CustomerName: "Công ty Một",
      CustomerPhone: "0901",
      CustomerEmail: "one@example.com",
      Region: "Miền Bắc",
      ServiceGroup: "Bảo hành",
      IsActive: true,
    });
  });
});
