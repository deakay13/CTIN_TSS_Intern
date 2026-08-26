import type { ITicketReadModel } from "../../contracts/ITicketContracts";

/** Canonical command-side version checks; SharePoint ETag remains authoritative at persistence. */
export const isExpectedTicketVersion = (ticket: ITicketReadModel, expectedVersion?: string): boolean =>
  Boolean(expectedVersion) && expectedVersion === ticket.version;

export const nextTicketVersion = (ticket: ITicketReadModel): string => {
  const currentVersion = ticket.version;
  const numericVersion = Number(currentVersion);
  return currentVersion && Number.isFinite(numericVersion)
    ? String(numericVersion + 1)
    : (currentVersion || "1");
};
