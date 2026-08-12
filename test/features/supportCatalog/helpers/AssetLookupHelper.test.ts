import { AssetLookupHelper } from "../../../../src/features/supportCatalog/helpers/AssetLookupHelper";

describe("AssetLookupHelper - Unit Tests", () => {
  let mockRepo: any;

  beforeEach(() => {
    mockRepo = {
      getAllItems: jest.fn(),
    };
  });

  it("returns numeric ID directly if input is already a number string", async () => {
    const result = await AssetLookupHelper.resolveVendorId(mockRepo, "42");
    expect(result).toBe(42);
    expect(mockRepo.getAllItems).not.toHaveBeenCalled();
  });

  it("resolves vendor ID by matching exact vendor name", async () => {
    mockRepo.getAllItems.mockResolvedValue([
      { Id: 1, VendorName: "Cisco Systems", VendorCode: "CSC" },
      { Id: 2, VendorName: "Juniper Networks", VendorCode: "JNP" },
    ]);

    const result = await AssetLookupHelper.resolveVendorId(mockRepo, "Cisco Systems");
    expect(result).toBe(1);
    expect(mockRepo.getAllItems).toHaveBeenCalledWith("TSS_Vendor");
  });

  it("resolves vendor ID by matching partial string when exact match is missing", async () => {
    mockRepo.getAllItems.mockResolvedValue([
      { Id: 10, VendorName: "Fortinet Inc", VendorCode: "FTNT" },
    ]);

    const result = await AssetLookupHelper.resolveVendorId(mockRepo, "Fortinet");
    expect(result).toBe(10);
  });

  it("returns undefined if vendor name cannot be resolved", async () => {
    mockRepo.getAllItems.mockResolvedValue([]);

    const result = await AssetLookupHelper.resolveVendorId(mockRepo, "NonExistentVendor");
    expect(result).toBeUndefined();
  });
});
