export type TicketMasterDataFailureCode = "MasterDataNotFound" | "MasterDataInactive" | "DeviceProjectMismatch" | "SeverityNotFound" | "ValidationFailed";

export const classifyTicketMasterDataError = (error: unknown): TicketMasterDataFailureCode => {
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  if (message.includes("severity")) return "SeverityNotFound";
  if (message.includes("does not belong") || message.includes("mismatch")) return "DeviceProjectMismatch";
  if (message.includes("inactive") || message.includes("operating") || message.includes("active status") || message.includes("service period")) return "MasterDataInactive";
  if (message.includes("not found") || message.includes("not configured")) return "MasterDataNotFound";
  return "ValidationFailed";
};
