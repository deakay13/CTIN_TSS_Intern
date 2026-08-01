import type {
  FormScopeType,
  IFrmScopeCatalogPort,
} from "@features/dynamicForms";

export default class FakeFrmScopeCatalogPort
implements IFrmScopeCatalogPort {
  public async isActiveScopeKey(
    scopeType: FormScopeType,
    valueKey: string,
  ): Promise<boolean> {
    if (scopeType === "Default") return !valueKey.trim();
    const activeKeys: Partial<Record<FormScopeType, readonly string[]>> = {
      Customer: ["CUSTOMER-01"],
      Project: ["PROJECT-01"],
      Severity: ["SEV-HIGH"],
      Status: ["IN-PROGRESS"],
    };
    return (activeKeys[scopeType] || []).indexOf(
      valueKey.trim().toUpperCase(),
    ) >= 0;
  }
}
