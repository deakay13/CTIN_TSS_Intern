import type { SupportRegion, SupportRole } from "@features/supportCore";

import type { ISupportAccess, SupportAction } from "../models/ISupportAccess";
import type { ISupportAccessRepository } from "../models/IStaffProfile";

const ROLE_ACTIONS: Record<SupportRole, readonly SupportAction[]> = {
  Dispatcher: ["ViewTicket", "CreateTicket", "TriageTicket", "AssignTicket"],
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
  ],
  ExecutiveReader: ["ViewTicket"],
};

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
    return access.isActive && access.permittedRegions.indexOf(region) >= 0;
  }

  public canPerform(access: ISupportAccess, action: SupportAction): boolean {
    return (
      access.isActive &&
      access.roles.some((role) => ROLE_ACTIONS[role].indexOf(action) >= 0)
    );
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
