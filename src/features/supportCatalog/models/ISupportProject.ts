import type { SupportRegion } from "@features/supportCore";

export interface ISupportProject {
  id: number;
  code: string;
  projectName?: string;
  customerName: string;
  customerCode?: string;
  customerId?: number;
  customerServiceStartAt?: Date;
  customerServiceEndAt?: Date;
  vendorServiceStartAt?: Date;
  vendorServiceEndAt?: Date;
  deviceId?: number;
  deviceIds?: number[];
  fullDevices?: { id: number; name: string }[];
  deviceName?: string;
  devicePartNumber?: string;
  deviceSerialNumber?: string;
  poId?: number;
  poIds?: number[];
  poCode?: string;
  poCodes?: string[];
  vendorId?: number;
  vendorID?: string;
  slaDefinitionId?: number;
  slaDefinitionLabel?: string;
  customerWarning?: string;
  vendorWarning?: string;
  owningRegion?: string;
  /** SharePoint IsActive flag, independent from service-window status. */
  administrativeIsActive?: boolean;
  isActive?: boolean;
  status?: string;
  /** SharePoint ETag used to reject stale Project updates. */
  etag?: string;
}
