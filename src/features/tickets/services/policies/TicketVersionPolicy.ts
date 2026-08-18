import type { ITicketReadModel } from "../../contracts/ITicketContracts";

/** Canonical command-side version checks; SharePoint ETag remains authoritative at persistence. */
export const isExpectedTicketVersion = (ticket: ITicketReadModel, expectedVersion?: string): boolean =>
  Boolean(expectedVersion) && expectedVersion === ticket.version;

export const nextTicketVersion = (ticket: ITicketReadModel): string =>
  String(Number(ticket.version || "0") + 1);
