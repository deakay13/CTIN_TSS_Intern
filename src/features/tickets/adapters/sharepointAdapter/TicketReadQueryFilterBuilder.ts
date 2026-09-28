import { TICKET_FIELDS } from "../../config/ticketSharePointSchema";
import type { ITicketQueryInput, TktStatus } from "../../contracts/ITicketContracts";

export const quoteODataLiteral = (value: string): string => `'${value.replace(/'/g, "''")}'`;

/** Builds only business filters. RBAC scope filters remain in the authorized query adapter. */
export const buildTicketBusinessFilter = (input: ITicketQueryInput): string | undefined => {
  const filters: string[] = [];
  const region = input.region?.trim();
  if (input.status) {
    const statuses = Array.isArray(input.status) ? input.status : [input.status];
    filters.push(`(${statuses.map((status: TktStatus) => `${TICKET_FIELDS.status} eq ${quoteODataLiteral(status)}`).join(" or ")})`);
  }
  if (input.customerId !== undefined) filters.push(`${TICKET_FIELDS.customerLookupId} eq ${input.customerId}`);
  if (input.projectId !== undefined) filters.push(`${TICKET_FIELDS.projectLookupId} eq ${input.projectId}`);
  if (input.assignedTeamId !== undefined) filters.push(`${TICKET_FIELDS.assignedTeamLookupId} eq ${input.assignedTeamId}`);
  if (input.assigneeId?.trim()) filters.push(`${TICKET_FIELDS.primaryAssignee}/EMail eq ${quoteODataLiteral(input.assigneeId.trim())}`);
  if (input.requesterEmail?.trim()) filters.push(`${TICKET_FIELDS.requesterEmail} eq ${quoteODataLiteral(input.requesterEmail.trim())}`);
  if (input.participantEmail?.trim()) {
    const email = quoteODataLiteral(input.participantEmail.trim());
    filters.push(`(${TICKET_FIELDS.requesterEmail} eq ${email} or ${TICKET_FIELDS.primaryAssignee}/EMail eq ${email})`);
  }
  if (input.priority) filters.push(`${TICKET_FIELDS.priority} eq ${quoteODataLiteral(input.priority)}`);
  if (input.ticketType) filters.push(`${TICKET_FIELDS.ticketType} eq ${quoteODataLiteral(input.ticketType)}`);
  if (region && region.toLowerCase() !== "all") {
    filters.push(`${TICKET_FIELDS.region} eq ${quoteODataLiteral(region)}`);
  }
  if (input.search?.trim()) {
    const rawSearch = input.search.trim();
    const search = quoteODataLiteral(rawSearch);
    if (rawSearch.includes("@")) {
      filters.push(`substringof(${search},${TICKET_FIELDS.requesterEmail})`);
    } else if (/^(tkt|tss)[-_]?\d+$/i.test(rawSearch) || /^\d+$/.test(rawSearch)) {
      filters.push(`substringof(${search},${TICKET_FIELDS.ticketNumber})`);
    } else {
      filters.push(`(substringof(${search},${TICKET_FIELDS.ticketNumber}) or substringof(${search},${TICKET_FIELDS.subject}))`);
    }
  }
  if (input.createdFrom) filters.push(`${TICKET_FIELDS.createdAt} ge datetime'${input.createdFrom.toISOString()}'`);
  if (input.createdTo) filters.push(`${TICKET_FIELDS.createdAt} le datetime'${input.createdTo.toISOString()}'`);
  return filters.length ? filters.join(" and ") : undefined;
};
