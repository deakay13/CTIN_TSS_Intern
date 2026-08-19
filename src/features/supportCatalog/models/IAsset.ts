export const ASSET_STATUSES = ["Operating", "Replaced", "Returned", "Retired"] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

export interface IAsset {
  id: number;
  assetCode: string;
  assetName: string;
  supportProjectId?: number;
  projectName?: string;
  projectCode?: string;
  customerName?: string;
  serialNumber?: string;
  vendorName: string;
  vendorId?: number;
  partNumber: string;
  assetType?: string;
  techGroup?: string;
  installationLocation?: string;
  warrantyStartAt?: Date; // SupportStartAt
  warrantyEndAt?: Date;   // SupportEndAt
  status: AssetStatus;
}
