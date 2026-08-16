import type { ITicketReadModel } from "../contracts/ITicketContracts";
import type { ITicketSlaReadGateway, ITicketSlaReadIssue, TicketSlaRelationState } from "../contracts/ITicketDependencyGateways";

export interface IOperationalSlaResult {
  readonly state: TicketSlaRelationState;
  readonly snapshot?: NonNullable<ITicketReadModel["slaSnapshot"]>;
  readonly message?: string;
}

export const getTicketAdapterErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export const relationFromSlaError = (error: unknown): ITicketSlaReadIssue => {
  const message = getTicketAdapterErrorMessage(error);
  return {
    state: /(invalid|more than one|was not found|not published|definition|missing|no readable)/i.test(message) ? "Invalid" : "Unavailable",
    message,
  };
};

export const loadOperationalSla = async (
  gateway: ITicketSlaReadGateway | undefined,
  readModel: ITicketReadModel,
): Promise<IOperationalSlaResult> => {
  if (!gateway) return { state: "Unavailable", message: "SLA read gateway is not configured." };
  try {
    const snapshot = await gateway.get(readModel.id);
    return snapshot ? { state: "Linked", snapshot } : { state: "Missing", message: `Ticket #${readModel.id} has no TSS_TicketSLA row.` };
  } catch (error) {
    return relationFromSlaError(error);
  }
};
