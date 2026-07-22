import * as React from "react";

import type { IAsset } from "../models/IAsset";

export interface IAssetsPageProps {
  assets?: readonly IAsset[];
}

export const AssetsPage: React.FC<IAssetsPageProps> = ({ assets = [] }) => (
  <section aria-labelledby="assets-page-title">
    <h1 id="assets-page-title">Tài sản và serial</h1>
    <ul>{assets.map((asset) => <li key={asset.id}>{asset.assetCode} · {asset.serialNumber}</li>)}</ul>
    {assets.length === 0 && <p>Chưa có tài sản trong phạm vi của bạn.</p>}
  </section>
);
