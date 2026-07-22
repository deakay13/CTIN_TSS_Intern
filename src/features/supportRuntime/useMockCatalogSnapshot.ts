import * as React from "react";

import type { IAsset, ISupportCategory, ISupportProject } from "@features/supportCatalog";
import type MockSupportCatalog from "@features/supportMock/MockSupportCatalog";

export interface IMockCatalogSnapshot {
  projects: readonly ISupportProject[];
  assets: readonly IAsset[];
  categories: readonly ISupportCategory[];
}

const EMPTY_SNAPSHOT: IMockCatalogSnapshot = {
  projects: [],
  assets: [],
  categories: [],
};

const loadSnapshot = async (catalog: MockSupportCatalog): Promise<IMockCatalogSnapshot> => {
  const [projects, assets, categories] = await Promise.all([
    catalog.listProjects(),
    catalog.listAssets(),
    catalog.listCategories(),
  ]);
  return { projects, assets, categories };
};

/** Keeps mock route composition in sync with the shared catalog persistence. */
export const useMockCatalogSnapshot = (catalog: MockSupportCatalog): IMockCatalogSnapshot => {
  const [snapshot, setSnapshot] = React.useState<IMockCatalogSnapshot>(EMPTY_SNAPSHOT);
  const reload = React.useCallback(() => {
    void loadSnapshot(catalog).then(setSnapshot);
  }, [catalog]);

  React.useEffect(() => {
    reload();
    return catalog.subscribe(reload);
  }, [catalog, reload]);

  return snapshot;
};
