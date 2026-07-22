import * as React from "react";

import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";

import type { IAsset } from "../models/IAsset";

export interface IAssetsPageProps {
  assets?: readonly IAsset[];
}

export const AssetsPage: React.FC<IAssetsPageProps> = ({ assets = [] }) => (
  <PageLayout title="Tài sản và serial">
    <ul>{assets.map((asset) => <li key={asset.id}>{asset.assetCode} · {asset.serialNumber}</li>)}</ul>
    {assets.length === 0 && <PageState kind="empty" message="Chưa có tài sản trong phạm vi của bạn." />}
  </PageLayout>
);
