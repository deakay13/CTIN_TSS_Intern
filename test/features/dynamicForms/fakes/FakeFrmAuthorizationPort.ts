import type {
  FrmPermission,
  IFrmAuthorizationPort,
} from "@features/dynamicForms";

export type FrmTestRole =
  | "OperationsManager"
  | "RegionalLead"
  | "SupportEngineer";

export interface IFrmTestActor {
  isActive: boolean;
  roles: readonly FrmTestRole[];
}

export default class FakeFrmAuthorizationPort
implements IFrmAuthorizationPort {
  public constructor(private readonly actor: IFrmTestActor) {}

  public can(permission: FrmPermission): boolean {
    if (!this.actor.isActive) return false;
    if (permission === "UseRuntimeForms") {
      return this.hasRole("OperationsManager") ||
        this.hasRole("RegionalLead") ||
        this.hasRole("SupportEngineer");
    }
    if (permission === "ViewTemplates") {
      return this.hasRole("OperationsManager") ||
        this.hasRole("RegionalLead");
    }
    return permission === "ManageTemplates" ||
      permission === "PublishTemplates"
      ? this.hasRole("OperationsManager")
      : false;
  }

  private hasRole(role: FrmTestRole): boolean {
    return this.actor.roles.indexOf(role) >= 0;
  }
}

