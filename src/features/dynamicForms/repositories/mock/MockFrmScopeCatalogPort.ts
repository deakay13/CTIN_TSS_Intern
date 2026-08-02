import type {
  FormScopeType,
  IFrmScopeCatalogPort,
} from "@features/dynamicForms";
import { MOCK_RECOGNIZED_SCOPE_KEYS } from "./mockFrmSeeds";

export default class MockFrmScopeCatalogPort
  implements IFrmScopeCatalogPort {
  public async isActiveScopeKey(
    scopeType: FormScopeType,
    valueKey: string,
  ): Promise<boolean> {
    const normalizedKey = (valueKey || "").trim().toUpperCase();

    if (scopeType === "Default") {
      return normalizedKey === "";
    }

    if (!normalizedKey) return false;

    const recognizedKeys = MOCK_RECOGNIZED_SCOPE_KEYS[scopeType] || [];
    return recognizedKeys.indexOf(normalizedKey) !== -1;
  }
}
