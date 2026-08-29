import {
  createAssetPageReader,
  normalizeVendorOptions,
} from "@features/supportCatalog/components/AssetCatalogManager";

describe("normalizeVendorOptions", () => {
  it("uses fallback manufacturers when the lookup has no usable options", () => {
    expect(normalizeVendorOptions([{ value: "", label: "" }], ["Cisco", "Juniper"])).toEqual([
      { value: "Cisco", label: "Cisco" },
      { value: "Juniper", label: "Juniper" },
    ]);
  });

  it("removes duplicate and blank manufacturer options", () => {
    expect(normalizeVendorOptions([
      { value: "Cisco", label: "Cisco" },
      { value: "cisco", label: "Cisco Systems" },
      { value: "", label: "Không hợp lệ" },
    ], ["Cisco", "Juniper"])).toEqual([
      { value: "Cisco", label: "Cisco" },
    ]);
  });

  it("preserves the catalog instance when calling listAssetsPage", async () => {
    const catalog = {
      marker: "catalog-instance",
      listAssetsPage: async function (this: { marker: string }) {
        return { items: [] as [], nextLink: this.marker };
      },
    } as any;

    const reader = createAssetPageReader(catalog);

    await expect(reader!({ pageSize: 10 })).resolves.toEqual({
      items: [],
      nextLink: "catalog-instance",
    });
  });

  it("disables cursor paging when the catalog has no paged reader", () => {
    expect(createAssetPageReader({} as any)).toBeUndefined();
  });
});
