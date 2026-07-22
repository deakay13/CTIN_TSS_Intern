export { default as SupportAccessRepository } from "./repositories/SupportAccessRepository";
export {
  canAccessSupportRegion,
  canAccessSupportProject,
  canAccessTicketScope,
  canPerformSupportAction,
  default as SupportAccessService,
} from "./services/SupportAccessService";
export { SUPPORT_ACTIONS, type ISupportAccess, type SupportAction } from "./models/ISupportAccess";
export type { ISupportAccessRepository, IStaffProfile } from "./models/IStaffProfile";
