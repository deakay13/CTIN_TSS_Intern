import type { SupportRegion, SupportRole } from "@features/supportCore";

export interface IStaffProfile {
  id: number;
  email: string;
  displayName: string;
  isActive: boolean;
  roles: readonly SupportRole[];
  homeRegion: SupportRegion;
  permittedRegions: readonly SupportRegion[];
  permittedSupportProjectIds: readonly number[];
  skillIds: readonly number[];
}

export interface ISupportAccessRepository {
  findByEmail(email: string): Promise<IStaffProfile | undefined>;
}
