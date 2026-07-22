import type { SupportRegion } from "@features/supportCore";

export interface ISupportProject {
  id: number;
  code: string;
  customerName: string;
  owningRegion: SupportRegion;
  customerServiceStartAt: Date;
  customerServiceEndAt: Date;
  vendorServiceStartAt?: Date;
  vendorServiceEndAt?: Date;
  isActive: boolean;
}
