export const ASSET_STATUSES = ["Operating", "Replaced", "Returned", "Retired"] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

export interface IAsset {
  id: number;
  assetCode: string;
  supportProjectId: number;
  serialNumber: string;
  vendorName?: string;
  partNumber?: string;
  installationLocation?: string;
  warrantyEndAt?: Date;
  status: AssetStatus;
}
