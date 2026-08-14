import { normalizeVendorOptions } from "@features/supportCatalog/components/AssetCatalogManager";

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
});
