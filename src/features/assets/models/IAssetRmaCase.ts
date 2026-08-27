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
  ticketId?: number | string;
  assetId: number;
  assetCode?: string;
  rmaCode?: string; // Mã hồ sơ RMA
  createdAt?: Date | string; // Ngày tạo phiếu RMA
  originalSerialNumber: string;
  replacementSerialNumber?: string;
  vendorCaseReference?: string;
  status: AssetRmaStatus;
  openedAt: Date | string; // RMACreatedDate (Ngày mở case)
  
  // New fields unified from SupportCatalog's IDeviceReplacement
  replacementAt?: Date | string; // Ngày thay thế
  note?: string;
  owner?: string;
  receivedAt?: Date | string;
  defectReceivedAt?: Date | string;
  defectReturnedAt?: Date | string;
}

export interface IAssetRmaEvent {
  id: number;
  rmaCaseId: number;
  ticketId: number;
  fromStatus?: AssetRmaStatus;
  toStatus: AssetRmaStatus;
  actor: {
    email: string;
    displayName: string;
  };
  occurredAt: Date;
  changes: Readonly<Record<string, unknown>>;
}
