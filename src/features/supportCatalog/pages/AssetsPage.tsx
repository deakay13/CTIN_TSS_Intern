import * as React from "react";
import { PageLayout } from "@core/ui/page/PageLayout";
import { type IAsset } from "../models/IAsset";
import type { ISupportCatalogManagement } from "../models/ISupportCatalogManagement";
import { AssetCatalogManager } from "../components/AssetCatalogManager";
import { ReadOnlyAssets } from "../components/AssetManager/ReadOnlyAssets";
import { useMdmContextQuery } from "../viewmodels/useMdmContextQuery";
import { useMdmDestinationAccessVM } from "../viewmodels/useMdmNavigationVM";
import { useMdmGuidedCreationIntent } from "../viewmodels/useMdmGuidedCreationIntent";
import type { IAssetNavigationProps } from "../components/AssetManager/ReadOnlyAssets";
import type { ISupportAccess } from "@features/supportAccess";
import type { IAssetRmaRepository } from "../../assets";

export interface IAssetsPageProps {
  assets?: readonly IAsset[];
  catalog?: ISupportCatalogManagement;
  access?: ISupportAccess;
  rmaRepository?: IAssetRmaRepository;
}

export const AssetsPage: React.FC<IAssetsPageProps> = ({
  assets,
  catalog,
  access,
  rmaRepository,
}) => {
  const query = useMdmContextQuery();
  const { pendingIntent, clearPendingIntent } = useMdmGuidedCreationIntent();
  const {
    canViewProjects,
    canCreateDevices,
    canCreateProjects,
  } = useMdmDestinationAccessVM();

  React.useEffect(() => {
    if (!catalog && pendingIntent) clearPendingIntent();
  }, [catalog, clearPendingIntent, pendingIntent]);

  const navigationProps: IAssetNavigationProps = {
    contextFilter: {
      projectId: query.projectId,
      invalid: query.invalidProjectId,
    },
    hasContext: Boolean(query.projectId) || query.invalidProjectId,
    onClearContext: () => query.clear("projectId"),
    canViewProjects,
    canCreateDevices,
    canCreateProjects,
    guidedIntent: pendingIntent,
    clearGuidedIntent: clearPendingIntent,
  };

  return (
    <PageLayout
      title="Danh sách Thiết bị"
      description="Quản lý thông tin thiết bị, serial number, trạng thái bảo hành và RMA"
    >
      {catalog ? (
        <AssetCatalogManager
          catalog={catalog}
          access={access}
          rmaRepository={rmaRepository}
          {...navigationProps}
        />
      ) : (
        <ReadOnlyAssets assets={assets || []} {...navigationProps} />
      )}
    </PageLayout>
  );
};
