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
    return scopeType === "Default" || valueKey.trim().length > 0;
  }
}

