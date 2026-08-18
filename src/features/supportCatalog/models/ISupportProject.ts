import type { SupportRegion } from "@features/supportCore";

export interface ISupportProject {
  id: number;
  code: string;
  projectName?: string;
  customerName: string;
  customerId?: number;
  customerServiceStartAt?: Date;
  customerServiceEndAt?: Date;
  vendorServiceStartAt?: Date;
  vendorServiceEndAt?: Date;
  deviceId?: number;
  deviceName?: string;
  poId?: number;
  poCode?: string;
  customerWarning?: string;
  vendorWarning?: string;
}
