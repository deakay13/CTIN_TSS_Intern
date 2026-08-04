import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  getMockSupportImportSchemas,
  getMockSupportImportSources,
  MockSupportImportDataSource,
} from "@features/supportMock";
import AssetRepository from "@features/supportCatalog/repositories/AssetRepository";
import SupportCategoryRepository from "@features/supportCatalog/repositories/SupportCategoryRepository";
import SupportProjectRepository from "@features/supportCatalog/repositories/SupportProjectRepository";
import SharePointSupportCatalogManagement from "@features/supportCatalog/services/SharePointSupportCatalogManagement";

export const useSharePointMdmRuntime = (context: WebPartContext) => {
  const supportCatalog = React.useMemo(
    () => new SharePointSupportCatalogManagement(context),
    [context],
  );

  const projectRepo = React.useMemo(
    () => new SupportProjectRepository(context),
    [context],
  );

  const categoryRepo = React.useMemo(
    () => new SupportCategoryRepository(context),
    [context],
  );

  const assetRepo = React.useMemo(
    () => new AssetRepository(context),
    [context],
  );

  const [projects, setProjects] = React.useState<any[]>([]);
  const [categories, setCategories] = React.useState<any[]>([]);
  const [assets, setAssets] = React.useState<any[]>([]);

  React.useEffect(() => {
    let active = true;
    void Promise.all([
      projectRepo.getAll().catch(() => []),
      categoryRepo.getAll().catch(() => []),
      assetRepo.getAll().catch(() => []),
    ]).then(([projList, catList, assetList]) => {
      if (active) {
        setProjects(projList);
        setCategories(catList);
        setAssets(assetList);
      }
    });
    return () => {
      active = false;
    };
  }, [projectRepo, categoryRepo, assetRepo]);

  const supportImportDataSource = React.useMemo(
    () => new MockSupportImportDataSource(),
    [],
  );
  const importSchemas = React.useMemo(getMockSupportImportSchemas, []);
  const importSources = React.useMemo(getMockSupportImportSources, []);

  return {
    assets: assets as any,
    importSchemas,
    importSources,
    supportCatalog,
    supportCategories: categories as any,
    supportImportDataSource,
    supportProjects: projects as any,
  };
};

export type SharePointMdmRuntime = ReturnType<typeof useSharePointMdmRuntime>;
