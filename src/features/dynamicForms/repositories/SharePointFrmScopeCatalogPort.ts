import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_CUSTOMERS_LIST_TITLE,
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_SEVERITY_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import { TICKET_STATUSES } from "@features/supportCore";
import type { IFrmScopeCatalogPort } from "../contracts/IFrmScopeCatalogPort";
import type { FormScopeType } from "../models/formTemplate";
import { equalsText } from "./queries/frmQueries";

type SharePointItem = Record<string, unknown>;

export default class SharePointFrmScopeCatalogPort
extends ListRepository
implements IFrmScopeCatalogPort {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async isActiveScopeKey(
    scopeType: FormScopeType,
    valueKey: string,
  ): Promise<boolean> {
    const normalized = valueKey.trim();
    if (scopeType === "Default") return !normalized;
    if (!normalized) return false;
    switch (scopeType) {
      case "Customer":
        return this.existsActive(
          ENV_TSS_CUSTOMERS_LIST_TITLE,
          "CustomerCode",
          normalized,
          "IsActive",
        );
      case "Project":
        return this.existsActive(
          ENV_TSS_PROJECTS_LIST_TITLE,
          "ProjectCode",
          normalized,
          "Status",
        );
      case "Severity":
        return this.existsActive(
          ENV_TSS_SEVERITY_LIST_TITLE,
          "SeverityCode",
          normalized,
        );
      case "Status":
        return TICKET_STATUSES.indexOf(normalized as never) >= 0;
      case "TicketType":
        return false;
      default:
        return false;
    }
  }

  private async existsActive(
    listTitle: string,
    keyField: string,
    valueKey: string,
    activeField?: string,
  ): Promise<boolean> {
    const result = await this.getItems<SharePointItem>(
      listTitle,
      {
        select: ["Id", ...(activeField ? [activeField] : [])],
        filter: equalsText(keyField, valueKey),
        top: 1,
      },
    );
    const item = result.items[0];
    if (!item) return false;
    if (!activeField) return true;
    const value = item[activeField];
    if (typeof value === "boolean") return value;
    if (typeof value === "string") {
      return ["Inactive", "Closed", "Archived", "Disabled"]
        .indexOf(value) < 0;
    }
    return false;
  }
}

