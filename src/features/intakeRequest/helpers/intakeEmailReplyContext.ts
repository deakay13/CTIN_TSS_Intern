import type { IIntakeEmailReplyContext } from
  "../contracts/IIntakeEmailReply";
import type { IIntakeRequest } from "../models/IIntakeRequest";

const toPositiveInteger = (value: number | string | undefined): number | undefined => {
  if (value === undefined || value === "") return undefined;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
};

export const createIntakeEmailReplyContext = (
  item: IIntakeRequest,
): IIntakeEmailReplyContext => ({
  intakeId: item.id,
  ticketId: toPositiveInteger(item.confirmedTicketId),
  referenceCode: item.convertedTicketId
    ? String(item.convertedTicketId)
    : item.requestNumber || item.intakeCode,
  recipientEmail: item.senderEmail || "",
  recipientName: item.senderName || "",
  sourceToRecipients: item.emailToRecipients,
  sourceCcRecipients: item.emailCcRecipients,
  customerKey: item.suggestedCustomerCode,
  projectKey: item.suggestedProjectCode,
  ticketTypeKey: item.ticketType,
  severityCode: item.severityCode,
  statusKey: undefined,
  summary: item.subject,
  issueDescription: item.content,
});
