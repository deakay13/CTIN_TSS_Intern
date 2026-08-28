import { renderHook } from "../../../helpers/renderHook";
import { useAssetProjectLinks } from "../../../../src/features/supportCatalog/components/AssetManager/useAssetHooks";
import type { IAsset } from "../../../../src/features/supportCatalog/models/IAsset";
import type { ISupportCatalogManagement } from "../../../../src/features/supportCatalog/models/ISupportCatalogManagement";

const asset = (id: number): IAsset => ({
  id,
  assetCode: `TB-${id}`,
  assetName: `Thiết bị ${id}`,
  vendorName: "Cisco",
  partNumber: "PN-001",
  status: "Operating",
});

describe("useAssetProjectLinks", () => {
  it("preserves the last successful hyperlinks when a refresh lookup fails", async () => {
    const linkedProject = {
      id: 101,
      code: "DA-001",
      customerName: "KH-001",
      owningRegion: "North",
      customerServiceStartAt: new Date("2026-01-01"),
      customerServiceEndAt: new Date("2026-12-31"),
      isActive: true,
      deviceIds: [1],
    } as const;
    const catalog = {
      getProjectsByDeviceIds: jest.fn()
        .mockResolvedValueOnce([linkedProject])
        .mockRejectedValueOnce(new Error("SharePoint unavailable")),
    } as unknown as ISupportCatalogManagement;

    const rendered = await renderHook(
      (props: { assets: readonly IAsset[] }) => useAssetProjectLinks(catalog, props.assets),
      { assets: [asset(1)] },
    );
    expect(rendered.getResult()).toEqual([linkedProject]);

    await rendered.rerender({ assets: [asset(2)] });
    expect(rendered.getResult()).toEqual([linkedProject]);
    rendered.unmount();
  });
});
