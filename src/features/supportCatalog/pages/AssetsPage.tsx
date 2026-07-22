import * as React from "react";

import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import { RmaCasePanel } from "@features/assets/components/RmaCasePanel";
import type { AssetRmaStatus, IAssetRmaCase, IAssetRmaEvent } from "@features/assets/models/IAssetRmaCase";

import type { IAsset } from "../models/IAsset";
import type { ISupportCatalogManagement } from "../models/ISupportCatalogManagement";
import { AssetCatalogManager } from "../components/AssetCatalogManager";

export interface IAssetsPageProps {
  assets?: readonly IAsset[];
  rmaCases?: readonly IAssetRmaCase[];
  rmaEventsByCaseId?: Readonly<Record<number, readonly IAssetRmaEvent[]>>;
  onTransitionRma?(rmaCaseId: number, status: AssetRmaStatus, replacementSerialNumber?: string): Promise<void> | void;
  catalog?: ISupportCatalogManagement;
}

export const AssetsPage: React.FC<IAssetsPageProps> = ({ assets = [], rmaCases = [], rmaEventsByCaseId = {}, onTransitionRma, catalog }) => (
  <PageLayout title="Tài sản và serial">
    {catalog ? <AssetCatalogManager catalog={catalog} /> : <>
      <ul>{assets.map((asset) => <li key={asset.id}>{asset.assetCode} · {asset.serialNumber}</li>)}</ul>
      {assets.length === 0 && <PageState kind="empty" message="Chưa có tài sản trong phạm vi của bạn." />}
    </>}
    {rmaCases.map((rmaCase) => <RmaCasePanel key={rmaCase.id} rmaCase={rmaCase} events={rmaEventsByCaseId[rmaCase.id] || []} onTransition={onTransitionRma} />)}
  </PageLayout>
);
