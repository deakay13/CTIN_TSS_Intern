import type { ITicketQueryInput, ITicketQueryPage, ITicketReadModel } from "../../contracts/ITicketContracts";
import { normalizeRegionCode } from "@features/supportCore";

/**
 * Applies the compatibility-store query semantics used only when the
 * production authorized-query gateway is not composed (for example, unit
 * tests). SharePoint filtering remains owned by its adapter.
 */
export const createTicketQueryFallbackPage = (
  items: readonly ITicketReadModel[],
  input?: ITicketQueryInput,
): ITicketQueryPage => {
  const page = Math.max(1, input?.page || 1);
  const pageSize = Math.min(100, Math.max(1, input?.pageSize || 10));
  const regionFilter = input?.region?.trim();
  const filtered = items.filter((item) =>
    (!input?.status || (Array.isArray(input.status) ? input.status.includes(item.status) : item.status === input.status)) &&
    (input?.customerId === undefined || item.customerId === input.customerId) &&
    (input?.projectId === undefined || item.projectId === input.projectId) &&
    (input?.assignedTeamId === undefined || item.assignedTeamId === input.assignedTeamId) &&
    (input?.assigneeId === undefined || item.primaryAssigneeId === input.assigneeId) &&
    (input?.priority === undefined || item.priority === input.priority) &&
    (input?.ticketType === undefined || item.ticketType === input.ticketType) &&
    (regionFilter === undefined
      || !regionFilter
      || regionFilter.toLowerCase() === "all"
      || normalizeRegionCode(item.region) === normalizeRegionCode(regionFilter)) &&
    (input?.participantEmail === undefined || item.requesterEmail === input.participantEmail || item.primaryAssigneeId === input.participantEmail) &&
    (input?.search === undefined || `${item.ticketCode} ${item.subject} ${item.description || ""}`.toLowerCase().includes(input.search.toLowerCase())) &&
    (input?.createdFrom === undefined || item.createdAt >= input.createdFrom) &&
    (input?.createdTo === undefined || item.createdAt <= input.createdTo),
  );
  const start = (page - 1) * pageSize;
  return { items: filtered.slice(start, start + pageSize), page, pageSize, hasNextPage: start + pageSize < filtered.length };
};
