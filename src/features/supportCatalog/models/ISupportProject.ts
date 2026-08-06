import type { SupportRegion } from "@features/supportCore";

export interface ISupportProject {
  id: number;
  code: string;
  projectName?: string;
  customerName: string;
  owningRegion: SupportRegion;
  customerServiceStartAt: Date;
  customerServiceEndAt: Date;
  vendorServiceStartAt?: Date;
  vendorServiceEndAt?: Date;
  slaPolicy?: string;
  supportTeam?: string;
  isActive: boolean;
  status?: string;
}
