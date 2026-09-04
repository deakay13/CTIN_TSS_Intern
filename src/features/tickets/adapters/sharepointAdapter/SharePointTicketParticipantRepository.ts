import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_TARGET_SITE_URL, ENV_TSS_TICKET_PARTICIPANTS_LIST_TITLE } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

export type TicketParticipantRole = "Assignee" | "Collaborator" | "Approver";
interface IParticipantRow {
  Id?: number;
  TicketIdId?: number;
  Role?: string;
  IsActive?: unknown;
  ParticipantId?: { EMail?: string };
}

/** TKT-owned participant persistence; no hard delete to preserve assignment audit. */
export default class SharePointTicketParticipantRepository extends ListRepository {
  public constructor(context: WebPartContext) { super(context, ENV_TSS_TARGET_SITE_URL); }

  public async add(input: { ticketId: number; participantLogin: string; role: TicketParticipantRole }): Promise<void> {
    const listTitle = this.listTitle();
    const participantId = await this.ensureUser(input.participantLogin);
    const participantKey = `${input.ticketId}:${participantId}:${input.role}`;
    const existing = await this.getItems<{ Id?: number; IsActive?: boolean }>(listTitle, {
      select: ["Id", "IsActive"],
      filter: `ParticipantKey eq '${participantKey.replace(/'/g, "''")}'`,
      top: 2,
    });
    if (existing.items.length > 1) throw new Error(`Duplicate TicketParticipant rows exist for ${participantKey}.`);
    if (existing.items[0]?.Id) {
      // Backfill both Person fields when reactivating a legacy row. The live
      // list still requires `Title`, `Participant` and canonical `ParticipantId`.
      await this.updateItem(listTitle, existing.items[0].Id, {
        // SharePoint keeps the built-in Title column required. Use the same
        // deterministic key as the idempotency key so reactivation never
        // changes the participant's business identity.
        Title: participantKey,
        ParticipantId: participantId,
        ParticipantIdId: participantId,
        IsActive: true,
      });
      return;
    }
    await this.addItem(listTitle, {
      // The live list keeps the built-in Title column required even though it
      // is not shown in the TKT UI.
      Title: participantKey,
      TicketIdId: input.ticketId,
      // The live list still has the legacy required `Participant` Person
      // field alongside the canonical `ParticipantId` field.
      ParticipantId: participantId,
      ParticipantIdId: participantId,
      Role: input.role,
      IsActive: true,
      ParticipantKey: participantKey,
    });
  }

  public async assignPrimary(ticketId: number, participantLogin: string): Promise<void> {
    const listTitle = this.listTitle();
    const current = await this.getItems<{ Id?: number; ParticipantId?: { EMail?: string } }>(listTitle, {
      select: ["Id", "ParticipantId/EMail"],
      expand: ["ParticipantId"],
      filter: `TicketIdId eq ${ticketId} and Role eq 'Assignee' and IsActive eq 1`,
      top: 200,
    });
    const normalized = participantLogin.trim().toLowerCase();
    const active = current.items.find((item) => item.ParticipantId?.EMail?.toLowerCase() === normalized);
    if (active) return;
    await Promise.all(current.items.filter((item) => item.Id).map((item) => this.updateItem(listTitle, item.Id as number, { IsActive: false })));
    await this.add({ ticketId, participantLogin, role: "Assignee" });
  }

  /** Makes the active assignment participant set exactly match the command. */
  public async synchronizeAssignment(input: {
    ticketId: number;
    primaryAssigneeLogin: string;
    collaboratorLogins: readonly string[];
  }): Promise<void> {
    const primary = input.primaryAssigneeLogin.trim().toLowerCase();
    const collaborators = Array.from(new Set(input.collaboratorLogins
      .map((login) => login.trim().toLowerCase())
      .filter((login) => login && login !== primary)));
    const desired = new Set<string>([
      `${primary}:Assignee`,
      ...collaborators.map((login) => `${login}:Collaborator`),
    ]);
    const current = await this.getItems<{ Id?: number; Role?: string; IsActive?: unknown; ParticipantId?: { EMail?: string } }>(this.listTitle(), {
      select: ["Id", "Role", "IsActive", "ParticipantId/EMail"],
      expand: ["ParticipantId"],
      filter: `TicketIdId eq ${input.ticketId}`,
      top: 200,
    });
    await this.add({ ticketId: input.ticketId, participantLogin: primary, role: "Assignee" });
    for (const collaborator of collaborators) {
      await this.add({ ticketId: input.ticketId, participantLogin: collaborator, role: "Collaborator" });
    }
    await Promise.all(current.items
      .filter((item) => isActiveParticipant(item.IsActive) && (item.Role === "Assignee" || item.Role === "Collaborator"))
      .filter((item) => {
        const email = item.ParticipantId?.EMail?.trim().toLowerCase();
        return !email || !desired.has(`${email}:${item.Role}`);
      })
      .filter((item) => item.Id)
      .map((item) => this.updateItem(this.listTitle(), item.Id as number, { IsActive: false })));

    const persisted = await this.list(input.ticketId);
    const persistedAssignment = new Set(persisted
      .filter((item) => item.isActive && (item.role === "Assignee" || item.role === "Collaborator"))
      .map((item) => `${item.login.trim().toLowerCase()}:${item.role}`));
    const missing = Array.from(desired).filter((key) => !persistedAssignment.has(key));
    const unexpected = Array.from(persistedAssignment).filter((key) => !desired.has(key));
    if (missing.length || unexpected.length) {
      throw new Error(`Ticket #${input.ticketId} participant synchronization read-back failed. Missing: ${missing.join(", ") || "none"}; unexpected: ${unexpected.join(", ") || "none"}.`);
    }
  }

  public async getPrimary(ticketId: number): Promise<string | undefined> {
    const items = await this.getItems<{ ParticipantId?: { EMail?: string } }>(this.listTitle(), {
      select: ["ParticipantId/EMail"], expand: ["ParticipantId"],
      filter: `TicketIdId eq ${ticketId} and Role eq 'Assignee' and IsActive eq 1`, top: 2,
    });
    if (items.items.length > 1) throw new Error(`Ticket #${ticketId} has more than one active primary assignee.`);
    return items.items[0]?.ParticipantId?.EMail;
  }

  public async list(ticketId: number): Promise<readonly { id: number; login: string; role: TicketParticipantRole; isActive: boolean }[]> {
    const items = await this.getAllItems<IParticipantRow>(this.listTitle(), {
      select: ["Id", "Role", "IsActive", "ParticipantId/EMail"],
      expand: ["ParticipantId"],
      filter: `TicketIdId eq ${ticketId}`,
      top: 200,
    });
    return items.map((item) => ({
      id: this.requiredId(item.Id),
      login: this.requiredText(item.ParticipantId?.EMail),
      role: this.requiredRole(item.Role),
      isActive: isActiveParticipant(item.IsActive),
    }));
  }

  /** Returns active participant emails grouped by ticket for scope evaluation. */
  public async listEmailsByTicketIds(ticketIds: readonly number[]): Promise<ReadonlyMap<number, readonly string[]>> {
    const ids = Array.from(new Set(ticketIds.filter((id) => Number.isInteger(id) && id > 0)));
    if (ids.length === 0) return new Map();
    const filter = `(${ids.map((id) => `TicketIdId eq ${id}`).join(" or ")}) and IsActive eq 1`;
    const items = await this.getAllItems<IParticipantRow>(this.listTitle(), {
      select: ["TicketIdId", "ParticipantId/EMail"],
      expand: ["ParticipantId"],
      filter,
      top: 200,
    });
    const grouped = new Map<number, Set<string>>();
    items.forEach((item) => {
      const ticketId = Number(item.TicketIdId);
      const email = item.ParticipantId?.EMail?.trim().toLowerCase();
      if (!Number.isInteger(ticketId) || ticketId <= 0 || !email) return;
      const current = grouped.get(ticketId) || new Set<string>();
      current.add(email);
      grouped.set(ticketId, current);
    });
    return new Map(Array.from(grouped.entries()).map(([ticketId, emails]) => [ticketId, Array.from(emails)]));
  }

  /** Resolves active participation before the ticket list is queried. */
  public async listTicketIdsForActiveParticipant(email: string): Promise<readonly number[]> {
    const normalized = email.trim().toLowerCase();
    if (!normalized) return [];
    const items = await this.getAllItems<IParticipantRow>(this.listTitle(), {
      select: ["TicketIdId"],
      filter: `ParticipantId/EMail eq '${normalized.replace(/'/g, "''")}' and IsActive eq 1`,
      expand: ["ParticipantId"],
      top: 50,
    });
    return Array.from(new Set(items
      .map((item) => Number(item.TicketIdId))
      .filter((ticketId) => Number.isInteger(ticketId) && ticketId > 0)));
  }

  public async deactivate(participantId: number): Promise<void> {
    await this.updateItem(this.listTitle(), participantId, { IsActive: false });
  }

  private listTitle(): string {
    if (!ENV_TSS_TICKET_PARTICIPANTS_LIST_TITLE) throw new Error("TSS_TICKET_PARTICIPANTS_LIST_TITLE is not configured.");
    return ENV_TSS_TICKET_PARTICIPANTS_LIST_TITLE;
  }

  private requiredId(value: unknown): number {
    const id = typeof value === "number" ? value : Number(value);
    if (!Number.isInteger(id) || id <= 0) throw new Error("Ticket participant is missing Id.");
    return id;
  }

  private requiredText(value: unknown): string {
    if (typeof value !== "string" || !value.trim()) throw new Error("Ticket participant is missing user email.");
    return value.trim();
  }

  private requiredRole(value: unknown): TicketParticipantRole {
    if (value === "Assignee" || value === "Collaborator" || value === "Approver") return value;
    throw new Error(`Ticket participant has invalid Role '${String(value)}'.`);
  }
}

function isActiveParticipant(value: unknown): boolean {
  if (value === true || value === 1) return true;
  return typeof value === "string" && ["true", "1"].includes(value.trim().toLowerCase());
}
