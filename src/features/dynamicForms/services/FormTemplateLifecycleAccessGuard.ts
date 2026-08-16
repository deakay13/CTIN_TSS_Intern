import type { IFrmAuthorizationPort } from "../contracts/IFrmAuthorizationPort";
import type { IFrmScopeCatalogPort } from "../contracts/IFrmScopeCatalogPort";
import type { IFormTemplateVersion } from "../models/formTemplate";
import { isFrmScopeAllowed } from "./policies/frmAuthorizationPolicy";

/** Authorization and active-scope checks shared by form-template lifecycle use cases. */
export default class FormTemplateLifecycleAccessGuard {
  public constructor(
    private readonly authorization: IFrmAuthorizationPort,
    private readonly scopes: IFrmScopeCatalogPort,
  ) {}

  public require(permission: Parameters<IFrmAuthorizationPort["can"]>[0]): void {
    if (!this.authorization.can(permission)) {
      throw new Error(`Cần quyền '${permission}' để thực hiện thao tác này.`);
    }
  }

  public canAccess(permission: Parameters<IFrmAuthorizationPort["can"]>[0], scope: IFormTemplateVersion["scope"]): boolean {
    return isFrmScopeAllowed(this.authorization, permission, scope);
  }

  public requireScopeAccess(permission: Parameters<IFrmAuthorizationPort["can"]>[0], scope: IFormTemplateVersion["scope"]): void {
    if (!this.canAccess(permission, scope)) {
      throw new Error("Bạn không có phạm vi dữ liệu phù hợp để thực hiện thao tác này.");
    }
  }

  public async requireActiveScope(template: IFormTemplateVersion): Promise<void> {
    if (template.scope.type !== "Default" && !await this.scopes.isActiveScopeKey(template.scope.type, template.scope.valueKey || "")) {
      throw new Error(`Giá trị phạm vi ${template.scope.type} '${template.scope.valueKey}' không hoạt động.`);
    }
  }
}
