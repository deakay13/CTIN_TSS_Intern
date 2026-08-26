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
  poCode?: string;
  vendorId?: number;
  vendorID?: string;
  slaDefinitionId?: number;
  slaDefinitionLabel?: string;
  customerWarning?: string;
  vendorWarning?: string;
  owningRegion?: string;
  isActive?: boolean;
  status?: string;
}
