import * as React from "react";
import type { ITicket } from "@features/tickets/models/ITicket";
import { TicketCommunicationPanel } from "@features/ticketCommunication";
import type { ITicketCommunicationUiRuntime } from "@features/ticketCommunication/contracts/TicketCommunicationUiRuntime";

export const TicketDetailCommunicationExtension: React.FC<{
  readonly ticket: ITicket;
  readonly runtime: ITicketCommunicationUiRuntime;
}> = ({ ticket, runtime }) => (
  <TicketCommunicationPanel ticketId={ticket.id} requesterEmail={ticket.requesterEmail} runtime={runtime} />
);
