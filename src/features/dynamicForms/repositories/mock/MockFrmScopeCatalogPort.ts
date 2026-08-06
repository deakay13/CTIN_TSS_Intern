import type {
  FormScopeType,
  IFrmScopeCatalogPort,
  ISampleTicketOption,
} from "@features/dynamicForms";
import { MOCK_RECOGNIZED_SCOPE_KEYS } from "./mockFrmSeeds";
import { SAMPLE_TICKETS_CATALOG } from "../../services/policies/sampleTicketsCatalog";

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

  public async listScopeOptions(
    scopeType: FormScopeType,
  ): Promise<readonly { key: string; text: string }[]> {
    if (scopeType === "Default") return [];
    const keys = MOCK_RECOGNIZED_SCOPE_KEYS[scopeType] || [];
    return keys.map((key) => ({ key, text: key }));
  }

  public async listSampleTickets(): Promise<readonly ISampleTicketOption[]> {
    return SAMPLE_TICKETS_CATALOG;
  }
}
