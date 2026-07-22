export const ASSET_RMA_STATUSES = [
  "Opened",
  "VendorAuthorized",
  "ReplacementReceived",
  "Closed",
  "Cancelled",
] as const;

export type AssetRmaStatus = (typeof ASSET_RMA_STATUSES)[number];

export interface IAssetRmaCase {
  id: number;
  ticketId: number;
  assetId: number;
  originalSerialNumber: string;
  replacementSerialNumber?: string;
  vendorCaseReference?: string;
  status: AssetRmaStatus;
  openedAt: Date;
}
