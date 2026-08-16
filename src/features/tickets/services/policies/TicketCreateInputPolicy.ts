import type { ICreateTicketCommand } from "../../contracts/ITicketContracts";
import { TKT_CHANNELS } from "../../contracts/ITicketContracts";

export interface ITicketCreateRequester {
  readonly email: string;
  readonly name: string;
}

export const validateTicketCreateInput = (command: ICreateTicketCommand): string | undefined => {
  const email = command.requesterEmail?.trim().toLowerCase() || "";
  const name = command.requesterName?.trim() || "";
  if (!command.subject.trim() || !command.description.trim() || !command.ticketType.trim() || !command.priority.trim()) return "Subject, ticket type and priority are required.";
  if (!email && !name) return "Requester email or requester name is required.";
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Requester email is invalid.";
  if (command.source === "Email" && !email) return "Email channel requires requester email.";
  if (!TKT_CHANNELS.includes(command.source as (typeof TKT_CHANNELS)[number])) return `Channel '${command.source}' is not configured for TKT.`;
  return undefined;
};

export const getTicketCreateRequester = (command: ICreateTicketCommand): ITicketCreateRequester => ({
  email: command.requesterEmail?.trim().toLowerCase() || "",
  name: command.requesterName?.trim() || "",
});
