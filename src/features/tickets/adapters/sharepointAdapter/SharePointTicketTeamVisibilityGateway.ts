import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_EMPLOYEES_LIST_TITLE,
  ENV_TSS_SUPPORT_TEAMS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TEAM_MEMBERS_LIST_TITLE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import { getEmployeeDisplayName } from "@core/helper/employeeHelper";

import type { ITicketTeamVisibilityGateway } from "../../contracts/ITicketDependencyGateways";

export interface ITicketTeamRecipient {
  readonly email: string;
  readonly displayName: string;
  readonly role: "PrimaryLeader" | "Member" | "Backup";
}

interface ITeamMemberRow {
  TeamId?: { Id?: unknown };
  EmployeeId?: { EMail?: unknown; Title?: unknown };
  MemberRole?: unknown;
}

interface ITeamRow { Id?: unknown; IsActive?: unknown; }
interface IEmployeeRow { Email?: unknown; Title?: unknown; IsTssActive?: unknown; }

const ACTIVE_SHAREPOINT_ROLES = ["Leader", "PrimaryLeader", "Member", "Backup"] as const;

/** Resolves current active support-team membership for Ticket visibility and notifications. */
export class SharePointTicketTeamVisibilityGateway
  extends ListRepository
  implements ITicketTeamVisibilityGateway {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async listActiveTeamIdsForUser(email: string): Promise<readonly number[]> {
    const normalized = this.normalizeEmail(email);
    if (!normalized) return [];
    const members = await this.memberRows(
      `EmployeeId/EMail eq '${this.escape(normalized)}'`,
    );
    const activeEmployeeEmails = new Set((await this.activeEmployees([normalized]))
      .map((employee) => this.normalizeEmail(employee.Email))
      .filter(Boolean));
    if (!activeEmployeeEmails.has(normalized)) return [];
    const teamIds = Array.from(new Set(members
      .filter((member) => Boolean(this.role(member.MemberRole)))
      .map((member) => this.lookupId(member.TeamId))
      .filter((id): id is number => id !== undefined)));
    return this.activeTeamIds(teamIds);
  }

  public async listActiveRecipients(teamId: number): Promise<readonly ITicketTeamRecipient[]> {
    if (!Number.isInteger(teamId) || teamId <= 0) return [];
    const activeTeams = await this.activeTeamIds([teamId]);
    if (activeTeams.length === 0) return [];
    const members = await this.memberRows(
      `TeamIdId eq ${teamId} and (${ACTIVE_SHAREPOINT_ROLES.map((role) => `MemberRole eq '${role}'`).join(" or ")})`,
    );
    const memberEmails = members
      .map((member) => this.normalizeEmail(member.EmployeeId?.EMail))
      .filter(Boolean);
    const employees = await this.activeEmployees(memberEmails);
    const employeeByEmail = new Map(employees
      .map((employee) => {
        const email = this.normalizeEmail(employee.Email);
        return email ? [email, employee] as const : undefined;
      })
      .filter((entry): entry is readonly [string, IEmployeeRow] => Boolean(entry)));
    const seen = new Set<string>();
    return members.flatMap((member) => {
      const role = this.role(member.MemberRole);
      const email = this.normalizeEmail(member.EmployeeId?.EMail);
      if (!role || !email || seen.has(email) || !employeeByEmail.has(email)) return [];
      seen.add(email);
      const employee = employeeByEmail.get(email);
      return [{
        email,
        displayName: getEmployeeDisplayName(employee, getEmployeeDisplayName(member.EmployeeId, email)),
        role,
      }];
    });
  }

  private async memberRows(filter: string): Promise<readonly ITeamMemberRow[]> {
    const listTitle = this.requiredConfig(ENV_TSS_TEAM_MEMBERS_LIST_TITLE, "TSS_TEAM_MEMBERS_LIST_TITLE");
    return this.getAllItems<ITeamMemberRow>(listTitle, {
      select: ["TeamId/Id", "EmployeeId/EMail", "EmployeeId/Title", "MemberRole"],
      expand: ["TeamId", "EmployeeId"],
      filter,
      top: 200,
    });
  }

  private async activeTeamIds(ids: readonly number[]): Promise<readonly number[]> {
    if (ids.length === 0) return [];
    const listTitle = this.requiredConfig(ENV_TSS_SUPPORT_TEAMS_LIST_TITLE, "TSS_SUPPORT_TEAMS_LIST_TITLE");
    const filter = ids.length === 1
      ? `Id eq ${ids[0]} and IsActive eq 1`
      : `(${ids.map((id) => `Id eq ${id}`).join(" or ")}) and IsActive eq 1`;
    const rows = await this.getAllItems<ITeamRow>(listTitle, { select: ["Id", "IsActive"], filter, top: 200 });
    return rows.map((row) => this.number(row.Id)).filter((id): id is number => id !== undefined);
  }

  private async activeEmployees(emails: readonly string[]): Promise<readonly IEmployeeRow[]> {
    const listTitle = this.requiredConfig(ENV_TSS_EMPLOYEES_LIST_TITLE, "TSS_EMPLOYEES_LIST_TITLE");
    const normalized = Array.from(new Set(emails.map((email) => this.normalizeEmail(email)).filter(Boolean)));
    if (normalized.length === 0) return [];
    const batches: string[][] = [];
    for (let offset = 0; offset < normalized.length; offset += 50) {
      batches.push(normalized.slice(offset, offset + 50));
    }
    const results = await Promise.all(batches.map((batch) => {
      const emailFilter = batch.length === 1
        ? `Email eq '${this.escape(batch[0])}'`
        : `(${batch.map((email) => `Email eq '${this.escape(email)}'`).join(" or ")})`;
      return this.getAllItems<IEmployeeRow>(listTitle, {
        select: ["Email", "Title", "IsTssActive"],
        filter: `IsTssActive eq 1 and ${emailFilter}`,
        top: 50,
      });
    }));
    return results.reduce<IEmployeeRow[]>((rows, batch) => rows.concat(batch), []);
  }

  private role(value: unknown): ITicketTeamRecipient["role"] | undefined {
    if (value === "Leader" || value === "PrimaryLeader") return "PrimaryLeader";
    if (value === "Member" || value === "Backup") return value;
    return undefined;
  }

  private lookupId(value: { Id?: unknown } | undefined): number | undefined {
    return this.number(value?.Id);
  }

  private number(value: unknown): number | undefined {
    const result = typeof value === "number" ? value : Number(value);
    return Number.isInteger(result) && result > 0 ? result : undefined;
  }

  private text(value: unknown): string | undefined {
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
  }

  private normalizeEmail(value: unknown): string {
    return typeof value === "string" ? value.trim().toLowerCase() : "";
  }

  private escape(value: string): string { return value.replace(/'/g, "''"); }

  private requiredConfig(value: string | undefined, name: string): string {
    if (!value) throw new Error(`${name} is not configured.`);
    return value;
  }
}
