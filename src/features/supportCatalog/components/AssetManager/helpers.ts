import { type IAssetListPage, type IAssetListPageRequest, type ISupportCatalogManagement } from "../../models/ISupportCatalogManagement";
import type { VendorOption } from "../AssetCatalogManager";

export const normalizeVendorOptions = (
  options: readonly Partial<VendorOption>[],
  fallbackNames: readonly string[],
): VendorOption[] => {
  const normalize = (items: readonly Partial<VendorOption>[]): VendorOption[] => {
    const seen = new Set<string>();
    const normalized: VendorOption[] = [];

    items.forEach((option) => {
      const value = String(option.value || "").trim();
      const label = String(option.label || option.vendorName || value).trim();
      if (!value || !label) return;

      const key = value.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      normalized.push({ ...option, value, label });
    });

    return normalized;
  };

  const normalized = normalize(options);
  return normalized.length > 0
    ? normalized
    : normalize(fallbackNames.map((name) => ({ value: name, label: name })));
};

export const createAssetPageReader = (
  catalog: ISupportCatalogManagement,
): ((request: IAssetListPageRequest) => Promise<IAssetListPage>) | undefined =>
  catalog.listAssetsPage
    ? (request) => catalog.listAssetsPage!(request)
    : undefined;
