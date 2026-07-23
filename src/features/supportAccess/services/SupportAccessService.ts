import type { SupportRegion, SupportRole } from "@features/supportCore";

import type { ISupportAccess, SupportAction } from "../models/ISupportAccess";
import type { ISupportAccessRepository } from "../models/IStaffProfile";

const ROLE_ACTIONS: Record<SupportRole, readonly SupportAction[]> = {
  Dispatcher: ["ViewTicket", "CreateTicket", "TriageTicket"],
  L1: ["ViewTicket", "CreateTicket", "UpdateTicket", "ResolveTicket"],
  L2: ["ViewTicket", "CreateTicket", "UpdateTicket", "ResolveTicket"],
  L3: ["ViewTicket", "CreateTicket", "UpdateTicket", "ResolveTicket"],
  RegionalLead: [
    "ViewTicket",
    "CreateTicket",
    "UpdateTicket",
    "TriageTicket",
    "AssignTicket",
    "EscalateTicket",
    "ResolveTicket",
    "CloseTicket",
    "ManageOnCall",
  ],
  OperationsManager: [
    "ViewTicket",
    "CreateTicket",
    "UpdateTicket",
    "TriageTicket",
    "AssignTicket",
    "EscalateTicket",
    "ResolveTicket",
    "CloseTicket",
    "ManageOnCall",
    "ManageCatalog",
    "ManageSupportOrganization",
  ],
  ExecutiveReader: ["ViewTicket"],
};

export const canAccessSupportRegion = (
  access: ISupportAccess,
  region: SupportRegion,
): boolean => access.isActive && access.permittedRegions.indexOf(region) >= 0;

export const canPerformSupportAction = (
  access: ISupportAccess,
  action: SupportAction,
): boolean =>
  access.isActive &&
  access.roles.some((role) => ROLE_ACTIONS[role].indexOf(action) >= 0);

export const canAccessSupportProject = (
  access: ISupportAccess,
  supportProjectId: number | undefined,
): boolean => {
  if (!access.isActive || supportProjectId === undefined) return access.isActive;
  if (access.roles.indexOf("OperationsManager") >= 0) return true;
  return access.permittedSupportProjectIds.indexOf(supportProjectId) >= 0;
};

export const canAccessTicketScope = (
  access: ISupportAccess,
  region: SupportRegion,
  supportProjectId: number | undefined,
): boolean =>
  canAccessSupportRegion(access, region) &&
  canAccessSupportProject(access, supportProjectId);

export default class SupportAccessService {
  public constructor(private readonly repository: ISupportAccessRepository) {}

  public async getAccess(email: string): Promise<ISupportAccess> {
    try {
      const profile = await this.repository.findByEmail(email);
      return profile
        ? { ...profile }
        : this.createDeniedAccess(email);
    } catch {
      return this.createDeniedAccess(email);
    }
  }

  public canAccessRegion(access: ISupportAccess, region: SupportRegion): boolean {
    return canAccessSupportRegion(access, region);
  }

  public canPerform(access: ISupportAccess, action: SupportAction): boolean {
    return canPerformSupportAction(access, action);
  }

  private createDeniedAccess(email: string): ISupportAccess {
    return {
      email,
      displayName: email,
      isActive: false,
      roles: [],
      permittedRegions: [],
      permittedSupportProjectIds: [],
      skillIds: [],
    };
  }
}
