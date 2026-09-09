import * as React from "react";
import { EMAIL_PHASE_2_UI } from "../../../../config/emailPhase2Ui";
import type { ITicket } from "@features/tickets/models/ITicket";
import { TicketCommunicationPanel } from "@features/ticketCommunication";
import type { ITicketCommunicationUiRuntime } from "@features/ticketCommunication/contracts/TicketCommunicationUiRuntime";

export const TicketDetailCommunicationExtension: React.FC<{
  readonly ticket: ITicket;
  readonly runtime: ITicketCommunicationUiRuntime;
}> = ({ ticket, runtime }) => EMAIL_PHASE_2_UI.ticketConversations ? (
  <TicketCommunicationPanel ticketId={ticket.id} requesterEmail={ticket.requesterEmail} runtime={runtime} />
) : null;
