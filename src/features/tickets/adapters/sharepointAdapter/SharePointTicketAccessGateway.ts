import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_EMPLOYEES_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type { ITicketActor, ITicketReadModel } from "../../contracts/ITicketContracts";
import type { ITicketAccessGateway } from "../../contracts/ITicketDependencyGateways";

interface ITicketAccessProfile {
  readonly email: string;
  readonly displayName: string;
  readonly isActive: boolean;
  readonly roles: readonly string[];
  readonly permittedRegions: readonly string[];
  readonly permittedSupportProjectIds: readonly number[];
  readonly skillIds: readonly number[];
}
interface IEmployeeAccessRow { Id?: unknown; Email?: unknown; Title?: unknown; FullName?: unknown; IsTssActive?: unknown; Region?: unknown; TssRole?: unknown; }

export class SharePointTicketAccessGateway extends ListRepository implements ITicketAccessGateway {
  private readonly accessRequests = new Map<string, Promise<ITicketAccessProfile>>();

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getAccess(email: string): Promise<ITicketAccessProfile> {
    const normalized = email.trim().toLowerCase();
    if (!normalized) return this.deniedProfile("");
    const inFlight = this.accessRequests.get(normalized);
    if (inFlight) return inFlight;

    const request = this.loadAccess(normalized);
    this.accessRequests.set(normalized, request);
    try {
      return await request;
    } finally {
      this.accessRequests.delete(normalized);
    }
  }

  private async loadAccess(normalized: string): Promise<ITicketAccessProfile> {
    const listTitle = this.requiredList(ENV_TSS_EMPLOYEES_LIST_TITLE, "TSS_EMPLOYEES_LIST_TITLE");
    const escaped = normalized.replace(/'/g, "''");
    const items = await this.getAllItems<IEmployeeAccessRow>(listTitle, {
      select: ["Id", "Email", "Title", "FullName", "IsTssActive", "Region", "TssRole"],
      filter: `Email eq '${escaped}'`,
      top: 2,
    });
    if (items.length > 1) throw new Error(`Multiple active-directory employee rows exist for '${normalized}'.`);
    const item = items[0];
    if (!item) return this.deniedProfile(normalized);
    const rowEmail = this.requiredText(item.Email, "TSS_Employees.Email").toLowerCase();
    const role = this.optionalText(item.TssRole);
    const region = this.optionalText(item.Region);
    return {
      email: rowEmail,
      displayName: this.requiredText(item.Title || item.FullName, "TSS_Employees.Title"),
      isActive: item.IsTssActive === true,
      roles: role ? [role] : [],
      permittedRegions: region ? [region] : [],
      permittedSupportProjectIds: [],
      skillIds: [],
    };
  }

  public async canCreate(actor: ITicketActor): Promise<boolean> {
    if (!actor?.email) return false;
    const profile = await this.getAccess(actor.email);
    return profile.isActive && profile.email === actor.email.trim().toLowerCase();
  }

  public async canUpdate(actor: ITicketActor, ticket: ITicketReadModel): Promise<boolean> {
    if (!actor?.email || !ticket || ticket.status === "Closed" || ticket.status === "Cancelled") return false;
    const profile = await this.getAccess(actor.email);
    return profile.isActive && profile.email === actor.email.trim().toLowerCase();
  }

  public async canRead(actor: ITicketActor, ticket: ITicketReadModel): Promise<boolean> {
    if (!actor?.email || !ticket) return false;
    const profile = await this.getAccess(actor.email);
    if (!profile.isActive || profile.email !== actor.email.trim().toLowerCase()) return false;
    return profile.permittedSupportProjectIds.length === 0 || profile.permittedSupportProjectIds.includes(ticket.projectId);
  }

  private deniedProfile(email: string): ITicketAccessProfile {
    return { email, displayName: "", isActive: false, roles: [], permittedRegions: [], permittedSupportProjectIds: [], skillIds: [] };
  }

  private requiredList(value: string | undefined, name: string): string {
    if (!value) throw new Error(`${name} is not configured.`);
    return value;
  }

  private requiredText(value: unknown, field: string): string {
    if (typeof value !== "string" || !value.trim()) throw new Error(`SharePoint access row is missing ${field}.`);
    return value.trim();
  }

  private optionalText(value: unknown): string | undefined {
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
  }
}
