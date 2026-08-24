import { AssetMapper } from "../../../../src/features/supportCatalog/helpers/AssetMapper";

describe("AssetMapper vendor support status", () => {
  it("derives the support warning from the device support end date", () => {
    const assetWithoutSupport = AssetMapper.mapAsset({
      Id: 1,
      DeviceCode: "TB-01",
      Status: "Operating",
    });
    const assetWithActiveSupport = AssetMapper.mapAsset({
      Id: 2,
      DeviceCode: "TB-02",
      SupportEndAt: "2100-01-01",
      Status: "Operating",
    });

    expect(assetWithoutSupport.vendorSupportStatus).toBe("SERVICE NOT PURCHASED");
    expect(assetWithActiveSupport.vendorSupportStatus).toBe("ACTIVE");
  });
});
