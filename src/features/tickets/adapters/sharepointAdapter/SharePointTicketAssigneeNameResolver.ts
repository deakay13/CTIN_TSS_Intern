import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_EMPLOYEES_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import type { ITicketReadModel } from "../../contracts/ITicketContracts";
import { ticketDiagnosticWarn } from "../../services/ticketDiagnostics";

interface ITssEmployeeNameRow {
  Title?: unknown;
  FullName?: unknown;
  Email?: unknown;
  EmployeeKey?: unknown;
}

const CHUNK_SIZE = 20;

/**
 * Resolves accented Vietnamese employee names from TSS_Employees (or HRM directory)
 * for ticket primary assignees, prioritizing Title (or FullName) over unaccented User Profile titles.
 * Uses in-memory caching to minimize SharePoint API calls.
 */
export class SharePointTicketAssigneeNameResolver extends ListRepository {
  private static readonly nameCache = new Map<string, string>();
  private static readonly missingCache = new Set<string>();

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  /**
   * Enriches an array of tickets with accented assignee names resolved from TSS_Employees.
   */
  public async enrichTickets(tickets: readonly ITicketReadModel[]): Promise<readonly ITicketReadModel[]> {
    if (!tickets.length) return tickets;

    const emails = tickets
      .map((t) => t.primaryAssigneeId?.trim().toLowerCase())
      .filter((e): e is string => Boolean(e));

    if (!emails.length) return tickets;

    const nameMap = await this.resolveNames(emails);
    if (!nameMap.size) return tickets;

    return tickets.map((ticket) => {
      const email = ticket.primaryAssigneeId?.trim().toLowerCase();
      if (!email) return ticket;
      const resolvedName = nameMap.get(email);
      if (!resolvedName || resolvedName === ticket.primaryAssigneeName) return ticket;
      return {
        ...ticket,
        primaryAssigneeName: resolvedName,
      };
    });
  }

  /**
   * Enriches a single ticket with accented assignee name resolved from TSS_Employees.
   */
  public async enrichTicket(ticket: ITicketReadModel | undefined): Promise<ITicketReadModel | undefined> {
    if (!ticket) return undefined;
    const email = ticket.primaryAssigneeId?.trim().toLowerCase();
    if (!email) return ticket;

    const nameMap = await this.resolveNames([email]);
    const resolvedName = nameMap.get(email);
    if (!resolvedName || resolvedName === ticket.primaryAssigneeName) return ticket;

    return {
      ...ticket,
      primaryAssigneeName: resolvedName,
    };
  }

  /**
   * Resolves a map of email -> accented Vietnamese name.
   */
  public async resolveNames(emails: readonly string[]): Promise<ReadonlyMap<string, string>> {
    const distinct = Array.from(new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean)));
    const needed = distinct.filter(
      (email) =>
        !SharePointTicketAssigneeNameResolver.nameCache.has(email) &&
        !SharePointTicketAssigneeNameResolver.missingCache.has(email),
    );

    if (needed.length > 0) {
      await this.fetchAndCache(needed);
    }

    const result = new Map<string, string>();
    for (const email of distinct) {
      const cached = SharePointTicketAssigneeNameResolver.nameCache.get(email);
      if (cached) {
        result.set(email, cached);
      }
    }
    return result;
  }

  private async fetchAndCache(emails: readonly string[]): Promise<void> {
    const listTitle = ENV_TSS_EMPLOYEES_LIST_TITLE || "TSS_Employees";

    for (let i = 0; i < emails.length; i += CHUNK_SIZE) {
      const chunk = emails.slice(i, i + CHUNK_SIZE);
      const filterParts = chunk.map((email) => {
        const escaped = email.replace(/'/g, "''");
        return `(Email eq '${escaped}' or EmployeeKey eq '${escaped}')`;
      });
      const filter = filterParts.join(" or ");

      try {
        const items = await this.getAllItems<ITssEmployeeNameRow>(listTitle, {
          select: ["Title", "FullName", "Email", "EmployeeKey"],
          filter,
          top: 200,
        });

        const foundEmails = new Set<string>();

        for (const item of items) {
          const title = typeof item.Title === "string" ? item.Title.trim() : "";
          const fullName = typeof item.FullName === "string" ? item.FullName.trim() : "";
          // Prioritize Title (Vietnamese accented name per HRM rule), fallback to FullName
          const preferredName = title || fullName;
          if (!preferredName) continue;

          const email = typeof item.Email === "string" ? item.Email.trim().toLowerCase() : "";
          const key = typeof item.EmployeeKey === "string" ? item.EmployeeKey.trim().toLowerCase() : "";

          if (email) {
            SharePointTicketAssigneeNameResolver.nameCache.set(email, preferredName);
            foundEmails.add(email);
          }
          if (key) {
            SharePointTicketAssigneeNameResolver.nameCache.set(key, preferredName);
            foundEmails.add(key);
          }
        }

        for (const email of chunk) {
          if (!foundEmails.has(email) && !SharePointTicketAssigneeNameResolver.nameCache.has(email)) {
            SharePointTicketAssigneeNameResolver.missingCache.add(email);
          }
        }
      } catch (error) {
        ticketDiagnosticWarn("[TKT_ASSIGNEE_NAME_RESOLVER]", {
          message: error instanceof Error ? error.message : String(error),
          emails: chunk,
        });
      }
    }
  }

  /** Clears cached names (for unit testing) */
  public static clearCache(): void {
    SharePointTicketAssigneeNameResolver.nameCache.clear();
    SharePointTicketAssigneeNameResolver.missingCache.clear();
  }
}
