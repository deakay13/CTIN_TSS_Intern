import type {
  FrmPermission,
  IFrmAuthorizationPort,
} from "@features/dynamicForms/contracts/IFrmAuthorizationPort";
import type { IFrmScopeCatalogPort } from "@features/dynamicForms/contracts/IFrmScopeCatalogPort";
import type { FormScopeType } from "@features/dynamicForms/models/formTemplate";

export type MockFrmRole =
  | "OperationsManager"
  | "RegionalLead"
  | "SupportEngineer";

export interface IMockFrmActor {
  isActive: boolean;
  roles: readonly MockFrmRole[];
}

export class MockFrmAuthorizationPort implements IFrmAuthorizationPort {
  public constructor(private readonly actor: IMockFrmActor) {}

  public can(permission: FrmPermission): boolean {
    if (!this.actor.isActive) return false;
    if (permission === "UseRuntimeForms") {
      return this.hasRole("OperationsManager") ||
        this.hasRole("RegionalLead") ||
        this.hasRole("SupportEngineer");
    }
    if (permission === "ViewTemplates") {
      return this.hasRole("OperationsManager") || this.hasRole("RegionalLead");
    }
    if (permission === "ManageTemplates" || permission === "PublishTemplates") {
      return this.hasRole("OperationsManager");
    }
    return false;
  }

  private hasRole(role: string): boolean {
    return this.actor.roles.some((candidate) => candidate === role);
  }
}

export class MockFrmScopeCatalogPort implements IFrmScopeCatalogPort {
  public async isActiveScopeKey(
    scopeType: FormScopeType,
    valueKey: string,
  ): Promise<boolean> {
    return scopeType === "Default" || valueKey.trim().length > 0;
  }
}
