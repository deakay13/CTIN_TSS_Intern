import type {
  ITicketCommandErrorContext,
  TicketCommandErrorCode,
} from "../../contracts/ITicketContracts";

export type TicketMasterDataFailureCode = Extract<
  TicketCommandErrorCode,
  | "MasterDataNotFound"
  | "MasterDataInactive"
  | "CustomerProjectMismatch"
  | "ProjectServiceNotStarted"
  | "ProjectServiceExpired"
  | "ProjectNotFound"
  | "CustomerInactive"
  | "DeviceNotFound"
  | "DeviceProjectMismatch"
  | "SeverityNotFound"
  | "SlaNotConfigured"
  | "ValidationFailed"
>;

export interface ITicketMasterDataErrorClassification {
  readonly code: TicketMasterDataFailureCode;
  readonly context?: ITicketCommandErrorContext;
}

interface IContextualTicketError extends Error {
  readonly ticketContext?: ITicketCommandErrorContext;
}

const contextOf = (error: unknown): ITicketCommandErrorContext | undefined => {
  if (!error || typeof error !== "object") return undefined;
  return (error as IContextualTicketError).ticketContext;
};

export const classifyTicketMasterDataError = (error: unknown): ITicketMasterDataErrorClassification => {
  const message = error instanceof Error ? error.message : String(error || "");
  const normalized = message.toLowerCase();
  const context = contextOf(error);

  if (/severity\s+#?\d+.*not found|severity.*not configured/i.test(message)) {
    return { code: "SeverityNotFound", context: context || { scope: "Severity" } };
  }
  if (/sla.*not configured|no (?:published|effective|valid) sla/i.test(normalized)) {
    return { code: "SlaNotConfigured", context: context || { scope: "SLA" } };
  }
  if (/does not belong to customer/i.test(normalized)) {
    return { code: "CustomerProjectMismatch", context: context || { scope: "Project" } };
  }
  if (/device.*does not belong to project|device.*project.*mismatch/i.test(normalized)) {
    return { code: "DeviceProjectMismatch", context: context || { scope: "Device" } };
  }
  if (/project\s+#?\d+\s+was not found/i.test(message)) {
    return { code: "ProjectNotFound", context: context || { scope: "Project" } };
  }
  if (/customer\s+#?\d+\s+is not active/i.test(message)) {
    return { code: "CustomerInactive", context: context || { scope: "Customer" } };
  }
  if (/device\s+#?\d+\s+was not found/i.test(message)) {
    return { code: "DeviceNotFound", context: context || { scope: "Device" } };
  }
  if (/project\s+#?\d+\s+has not started its service period/i.test(message)) {
    return { code: "ProjectServiceNotStarted", context: context || { scope: "Project" } };
  }
  if (/project\s+#?\d+\s+(?:is not active|is outside its service period)/i.test(message)) {
    return { code: "ProjectServiceExpired", context: context || { scope: "Project" } };
  }
  if (/inactive|operating|active status|service period/i.test(normalized)) {
    return { code: "MasterDataInactive", context };
  }
  if (/not found|not configured/i.test(normalized)) {
    return { code: "MasterDataNotFound", context };
  }
  return { code: "ValidationFailed", context };
};
