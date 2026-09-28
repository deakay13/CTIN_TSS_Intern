import type { ITicketQueryInput, TktStatus } from "../../contracts/ITicketContracts";
import { TICKET_FIELDS } from "../../config/ticketSharePointSchema";

const quote = (value: string): string => `'${value.replace(/'/g, "''")}'`;

/** Builds bounded TKT list filters from the canonical query contract. */
export const buildTicketListFilter = (input?: ITicketQueryInput): string | undefined => {
  if (!input) return undefined;
  const filters: string[] = [];
  const region = input.region?.trim();
  if (input.status) {
    const statuses = Array.isArray(input.status) ? input.status : [input.status];
    if (statuses.length) filters.push(`(${statuses.map((status: TktStatus) => `Status eq ${quote(status)}`).join(" or ")})`);
  }
  if (input.customerId !== undefined) filters.push(`CustomerIdId eq ${input.customerId}`);
  if (input.projectId !== undefined) filters.push(`ProjectIdId eq ${input.projectId}`);
  if (input.assignedTeamId !== undefined) filters.push(`AssignedTeamIdId eq ${input.assignedTeamId}`);
  if (input.assigneeId) filters.push(`PrimaryAssignee/EMail eq ${quote(input.assigneeId.trim())}`);
  if (input.requesterEmail) {
    const requester = quote(input.requesterEmail.trim());
    filters.push(`(RequesterEmail eq ${requester} or PrimaryAssignee/EMail eq ${requester})`);
  }
  if (input.priority) filters.push(`Priority eq ${quote(input.priority)}`);
  if (input.ticketType) filters.push(`TicketType eq ${quote(input.ticketType)}`);
  if (region && region.toLowerCase() !== "all") {
    filters.push(`${TICKET_FIELDS.region} eq ${quote(region)}`);
  }
  if (input.search?.trim()) {
    const search = quote(input.search.trim());
    filters.push(`(substringof(${search},TicketCode) or substringof(${search},Subject) or substringof(${search},RequesterEmail) or substringof(${search},CustomerCode) or substringof(${search},ProjectCode) or substringof(${search},DeviceCode) or substringof(${search},SerialNumber))`);
  }
  if (input.createdFrom) filters.push(`Created ge datetime'${input.createdFrom.toISOString()}'`);
  if (input.createdTo) filters.push(`Created le datetime'${input.createdTo.toISOString()}'`);
  return filters.length ? filters.join(" and ") : undefined;
};
