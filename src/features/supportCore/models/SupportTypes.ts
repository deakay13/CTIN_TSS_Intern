import type { SupportRegion, SupportRole } from "./SupportEnums";

export interface IActorRef {
  email: string;
  displayName: string;
}

export interface ISupportAccessScope {
  roles: readonly SupportRole[];
  permittedRegions: readonly SupportRegion[];
  permittedSupportProjectIds: readonly number[];
}
