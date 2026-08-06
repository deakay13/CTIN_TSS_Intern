import type { FormScopeType } from "../models/formTemplate";
import type { IRuntimeFormContext } from "../models/runtimeForm";

export interface ISampleTicketOption {
  ticketCode: string;
  title: string;
  context: IRuntimeFormContext;
}

export interface IFrmScopeCatalogPort {
  isActiveScopeKey(
    scopeType: FormScopeType,
    valueKey: string,
  ): Promise<boolean>;
  listScopeOptions?(
    scopeType: FormScopeType,
  ): Promise<readonly { key: string; text: string }[]>;
  listSampleTickets?(): Promise<readonly ISampleTicketOption[]>;
}
