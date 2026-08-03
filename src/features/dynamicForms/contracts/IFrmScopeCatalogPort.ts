import type { FormScopeType } from "../models/formTemplate";

export interface IFrmScopeCatalogPort {
  isActiveScopeKey(
    scopeType: FormScopeType,
    valueKey: string,
  ): Promise<boolean>;
}
