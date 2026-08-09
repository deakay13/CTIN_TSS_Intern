import {
  type ISupportCategoryRepository,
  SupportCategoryService,
} from "@features/supportCatalog";

class FakeSupportCategoryRepository implements ISupportCategoryRepository {
  public constructor(private readonly existingCodes: readonly string[] = []) {}

  public async existsByCode(code: string): Promise<boolean> {
    return this.existingCodes.indexOf(code) >= 0;
  }
}

describe("SupportCategoryService", () => {
  it("normalizes a support category code and rejects duplicate master data", async () => {
    const service = new SupportCategoryService(
      new FakeSupportCategoryRepository(["NETWORK"]),
    );

    await expect(service.prepareCreate({ code: " network ", name: "Network" })).rejects.toThrow("already exists");
    await expect(service.prepareCreate({ code: " hardware ", name: "Hardware" })).resolves.toEqual({
      code: "HARDWARE",
      name: "Hardware",
      isActive: true,
    });
  });

  it("throws error if code or name is empty", async () => {
    const service = new SupportCategoryService(new FakeSupportCategoryRepository());
    await expect(service.prepareCreate({ code: "", name: "Name" })).rejects.toThrow("Support category code and name are required.");
    await expect(service.prepareCreate({ code: "Code", name: "  " })).rejects.toThrow("Support category code and name are required.");
  });
});
