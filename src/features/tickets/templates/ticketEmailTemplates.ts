import type { IActorRef } from "@features/supportCore";

import type { ITicket } from "../models/ITicket";

export interface ITicketNotificationIntent {
  id: string;
  recipient: IActorRef;
  subject: string;
  content: string;
}

export interface IEscalationEmailTemplateInput {
  ticket: ITicket;
  level: string;
  reason: string;
  recipient: IActorRef;
}

export const createEscalationNotificationIntent = (
  input: IEscalationEmailTemplateInput,
): ITicketNotificationIntent => ({
  id: [
    "escalation",
    input.ticket.id,
    input.level,
    input.recipient.email.toLowerCase(),
  ].join(":"),
  recipient: input.recipient,
  subject: `Ticket ${input.ticket.ticketNumber} escalated to ${input.level}`,
  content: [
    `Ticket: ${input.ticket.ticketNumber}`,
    `Summary: ${input.ticket.summary}`,
    `Escalation level: ${input.level}`,
    `Reason: ${input.reason}`,
  ].join("\n"),
});
