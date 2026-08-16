import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_EMPLOYEES_LIST_TITLE,
  ENV_TSS_SUPPORT_TEAMS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TEAM_MEMBERS_LIST_TITLE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type {
  ITicketAssignmentEligibilityDecision,
  ITicketAssignmentEligibilityGateway,
} from "../../contracts/ITicketDependencyGateways";

interface ITeamRow { Id?: unknown; IsActive?: unknown; }
interface IMemberRow { EmployeeId?: { EMail?: unknown }; }
interface IEmployeeRow { Email?: unknown; IsTssActive?: unknown; }

/** Command-only membership check; workload queries stay in the UI catalog. */
export class SharePointTicketAssignmentEligibilityGateway
extends ListRepository
implements ITicketAssignmentEligibilityGateway {
  public constructor(context: WebPartContext) { super(context, ENV_TSS_TARGET_SITE_URL); }

  public async validate(input: {
    readonly teamId: number;
    readonly assigneeId: string;
    readonly collaboratorIds: readonly string[];
  }): Promise<ITicketAssignmentEligibilityDecision> {
    const teams = await this.getItems<ITeamRow>(this.list(ENV_TSS_SUPPORT_TEAMS_LIST_TITLE, "TSS_SUPPORT_TEAMS_LIST_TITLE"), {
      select: ["Id", "IsActive"], filter: `Id eq ${input.teamId} and IsActive eq 1`, top: 2,
    });
    if (teams.items.length !== 1) return { allowed: false, reason: "Assigned Team is inactive or unavailable." };

    const members = await this.getAllItems<IMemberRow>(this.list(ENV_TSS_TEAM_MEMBERS_LIST_TITLE, "TSS_TEAM_MEMBERS_LIST_TITLE"), {
      select: ["EmployeeId/EMail"], expand: ["EmployeeId"], filter: `TeamIdId eq ${input.teamId}`, top: 200,
    });
    const activeEmployees = await this.getAllItems<IEmployeeRow>(this.list(ENV_TSS_EMPLOYEES_LIST_TITLE, "TSS_EMPLOYEES_LIST_TITLE"), {
      select: ["Email", "IsTssActive"], filter: "IsTssActive eq 1", top: 200,
    });
    const active = new Set(activeEmployees
      .filter((employee) => employee.IsTssActive === true)
      .map((employee) => this.email(employee.Email))
      .filter(Boolean));
    const eligible = new Set(members
      .map((member) => this.email(member.EmployeeId?.EMail))
      .filter((email) => Boolean(email) && active.has(email)));
    const requested = [input.assigneeId, ...input.collaboratorIds]
      .map((value) => this.email(value)).filter(Boolean);
    const invalid = requested.find((email) => !eligible.has(email));
    return invalid
      ? { allowed: false, reason: `Assignment user '${invalid}' is not an active member of the selected Team.` }
      : { allowed: true };
  }

  private list(value: string | undefined, name: string): string {
    if (!value) throw new Error(`${name} is not configured.`);
    return value;
  }

  private email(value: unknown): string {
    return typeof value === "string" ? value.trim().toLowerCase() : "";
  }
}
