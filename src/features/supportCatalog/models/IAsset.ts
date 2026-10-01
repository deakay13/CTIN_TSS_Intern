import { SUPPORT_ASSET_STATUSES, type SupportAssetStatus } from "@features/supportCore";
import type { VendorSupportStatus } from "../helpers/VendorSupportStatus";

export const ASSET_STATUSES = SUPPORT_ASSET_STATUSES;
export type AssetStatus = SupportAssetStatus;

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
  warrantyStartAt?: Date; // Derived from TSS_ProjectPODevices.SupportStartAt
  warrantyEndAt?: Date;   // Derived from TSS_ProjectPODevices.SupportEndAt
  vendorSupportStatus?: VendorSupportStatus;
  status: AssetStatus;
}
