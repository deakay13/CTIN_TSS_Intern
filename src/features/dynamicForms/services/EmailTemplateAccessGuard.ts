import type { IFrmAuthorizationPort } from "../contracts/IFrmAuthorizationPort";
import type { IEmailTemplate } from "../models/emailTemplate";
import { isFrmScopeAllowed } from "./policies/frmAuthorizationPolicy";

export default class EmailTemplateAccessGuard {
  public constructor(private readonly authorization: IFrmAuthorizationPort) {}

  public can(permission: Parameters<IFrmAuthorizationPort["can"]>[0], scope?: IEmailTemplate["scope"]): boolean {
    return this.authorization.can(permission) && (!scope || isFrmScopeAllowed(this.authorization, permission, scope));
  }

  public require(permission: Parameters<IFrmAuthorizationPort["can"]>[0]): void {
    if (!this.authorization.can(permission)) throw new Error(`Cần quyền '${permission}' để thực hiện thao tác này.`);
  }

  public requireScope(permission: Parameters<IFrmAuthorizationPort["can"]>[0], scope: IEmailTemplate["scope"]): void {
    if (!isFrmScopeAllowed(this.authorization, permission, scope)) throw new Error("Bạn không có phạm vi dữ liệu phù hợp để thực hiện thao tác này.");
  }
}
