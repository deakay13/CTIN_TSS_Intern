import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_SEVERITY_LIST_TITLE,
  ENV_TSS_SUPPORT_TEAMS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TEAM_SCOPES_LIST_TITLE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type { ITicketRoutingGateway } from "../../contracts/ITicketDependencyGateways";

interface ILookup { Id?: number; }
interface IProjectRow { Id?: unknown; ProjectCode?: unknown; }
interface ISeverityRow { Id?: unknown; SeverityCode?: unknown; }
interface ITeamScopeRow { Id?: unknown; ScopeType?: unknown; ScopeValueKey?: unknown; Priority?: unknown; TeamId?: ILookup; TeamIdId?: unknown; }
interface ITeamRow { Id?: unknown; IsActive?: unknown; }

export class SharePointTicketRoutingGateway extends ListRepository implements ITicketRoutingGateway {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async suggestTeam(input: { projectId: number; severityId: number; ticketType?: string; technology?: string }): Promise<number | undefined> {
    const scopesList = this.requiredList(ENV_TSS_TEAM_SCOPES_LIST_TITLE, "TSS_TEAM_SCOPES_LIST_TITLE");
    const projectsList = this.requiredList(ENV_TSS_PROJECTS_LIST_TITLE, "TSS_PROJECTS_LIST_TITLE");
    const severityList = this.requiredList(ENV_TSS_SEVERITY_LIST_TITLE, "TSS_SEVERITY_LIST_TITLE");
    const teamsList = this.requiredList(ENV_TSS_SUPPORT_TEAMS_LIST_TITLE, "TSS_SUPPORT_TEAMS_LIST_TITLE");
    const [project, severity, scopes] = await Promise.all([
      this.getItemById<IProjectRow>(projectsList, input.projectId, { select: ["Id", "ProjectCode"] }),
      this.getItemById<ISeverityRow>(severityList, input.severityId, { select: ["Id", "SeverityCode"] }),
      this.getAllItems<ITeamScopeRow>(scopesList, {
        select: ["Id", "ScopeType", "ScopeValueKey", "Priority", "TeamId/Id"],
        expand: ["TeamId"],
        filter: "IsActive eq 1",
        top: 200,
      }),
    ]);
    const projectCode = this.requiredText(project?.ProjectCode, "ProjectCode");
    const severityCode = this.requiredText(severity?.SeverityCode, "SeverityCode");
    const candidates = scopes.filter((scope) =>
      (scope.ScopeType === "Project" && scope.ScopeValueKey === projectCode) ||
      (scope.ScopeType === "Severity" && scope.ScopeValueKey === severityCode) ||
      scope.ScopeType === "Default",
    );
    if (!candidates.length) return undefined;
    const bestPriority = Math.min(...candidates.map((item) => this.requiredNumber(item.Priority, "TeamScope.Priority")));
    const best = candidates.filter((item) => Number(item.Priority) === bestPriority);
    if (best.length > 1) throw new Error(`Routing configuration has a Priority tie for Project #${input.projectId}.`);
    const teamId = this.lookupId(best[0].TeamId, best[0].TeamIdId);
    if (!teamId) throw new Error("Routing configuration is missing TeamId.");
    const team = await this.getItemById<ITeamRow>(teamsList, teamId, { select: ["Id", "IsActive"] });
    if (!team || team.IsActive !== true) throw new Error(`Suggested support team #${teamId} is not active.`);
    return teamId;
  }

  private requiredList(value: string | undefined, name: string): string {
    if (!value) throw new Error(`${name} is not configured.`);
    return value;
  }

  private requiredText(value: unknown, field: string): string {
    if (typeof value !== "string" || !value.trim()) throw new Error(`Routing data is missing ${field}.`);
    return value.trim();
  }

  private requiredNumber(value: unknown, field: string): number {
    const number = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(number)) throw new Error(`Routing data is missing ${field}.`);
    return number;
  }

  private lookupId(value: unknown, valueId: unknown): number | undefined {
    const lookup = value && typeof value === "object" ? value as ILookup : undefined;
    const id = lookup?.Id ?? valueId;
    const number = typeof id === "number" ? id : Number(id);
    return Number.isInteger(number) && number > 0 ? number : undefined;
  }
}
