import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_EMPLOYEES_LIST_TITLE,
  ENV_TSS_SUPPORT_TEAMS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TEAM_MEMBERS_LIST_TITLE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import { validateAssignmentCapability } from '../validateAssignmentCapability';

import type {
  ITicketAssignmentEligibilityDecision,
  ITicketAssignmentEligibilityGateway,
  ITicketRoutingGateway,
  ITicketRoutingRecommendation,
} from "../../contracts/ITicketDependencyGateways";

interface ITeamRow { Id?: unknown; IsActive?: unknown; }
interface IMemberRow { EmployeeId?: { EMail?: unknown }; }
interface IEmployeeRow { Email?: unknown; IsTssActive?: unknown; }

/** Command-only membership check; workload queries stay in the UI catalog. */
export class SharePointTicketAssignmentEligibilityGateway
extends ListRepository
implements ITicketAssignmentEligibilityGateway {
  public constructor(
    context: WebPartContext,
    private readonly routingGateway?: ITicketRoutingGateway,
  ) { super(context, ENV_TSS_TARGET_SITE_URL); }

  public async validate(input: {
    readonly teamId: number;
    readonly assigneeId: string;
    readonly collaboratorIds: readonly string[];
    readonly routingRegion?: string;
    readonly routingProjectKey?: string;
    readonly routingDomainKey?: string;
    readonly routingSpecializationKey?: string;
    readonly routingTechnologyKey?: string;
  }): Promise<ITicketAssignmentEligibilityDecision> {
    const hasRoutingContext = Boolean(input.routingRegion && input.routingDomainKey);

    // These reads/checks are independent of each other, so fetch them concurrently
    // instead of one SharePoint round-trip at a time.
    const [teams, members, activeEmployees, capabilityDecision, recommendation] = await Promise.all([
      this.getItems<ITeamRow>(this.list(ENV_TSS_SUPPORT_TEAMS_LIST_TITLE, "TSS_SUPPORT_TEAMS_LIST_TITLE"), {
        select: ["Id", "IsActive"], filter: `Id eq ${input.teamId} and IsActive eq 1`, top: 2,
      }),
      this.getAllItems<IMemberRow>(this.list(ENV_TSS_TEAM_MEMBERS_LIST_TITLE, "TSS_TEAM_MEMBERS_LIST_TITLE"), {
        select: ["EmployeeId/EMail"], expand: ["EmployeeId"], filter: `TeamIdId eq ${input.teamId}`, top: 200,
      }),
      this.getAllItems<IEmployeeRow>(this.list(ENV_TSS_EMPLOYEES_LIST_TITLE, "TSS_EMPLOYEES_LIST_TITLE"), {
        select: ["Email", "IsTssActive"], filter: "IsTssActive eq 1", top: 200,
      }),
      validateAssignmentCapability(this.routingGateway, input),
      hasRoutingContext && this.routingGateway
        ? this.routingGateway.suggestTeam({
          region: input.routingRegion,
          projectKey: input.routingProjectKey,
          domainKey: input.routingDomainKey,
          specializationKey: input.routingSpecializationKey,
          technologyKey: input.routingTechnologyKey,
        })
        : Promise.resolve<ITicketRoutingRecommendation | undefined>(undefined),
    ]);

    if (teams.items.length !== 1) return { allowed: false, reason: "Assigned Team is inactive or unavailable." };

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
    if (invalid) return { allowed: false, reason: `Assignment user '${invalid}' is not an active member of the selected Team.` };

    if (capabilityDecision) return capabilityDecision;
    if (hasRoutingContext) {
      if (!this.routingGateway || !recommendation) {
        return { allowed: false, reason: "Nguồn định tuyến để kiểm tra Chuyên môn Ticket chưa được cấu hình." };
      }
      if (recommendation.requiresManualDispatch) return { allowed: false, reason: recommendation.conflictReason || "Chưa xác minh được năng lực theo tiêu chí đã chọn." };
      const match = recommendation.rankedTeams.find((team) => team.teamId === input.teamId);
      if (!match || !match.eligibleMemberIds?.length) {
        return { allowed: false, reason: "Nhóm được chọn không có nhân sự đủ năng lực Lĩnh vực/Chuyên môn theo yêu cầu của Ticket." };
      }
      const eligibleIdentities = new Set(match.eligibleMemberIds.map((value) => this.email(value)));
      const assigneeIdentity = this.email(input.assigneeId);
      if (!eligibleIdentities.has(assigneeIdentity)) {
        return { allowed: false, reason: `Nhân sự '${assigneeIdentity}' không đủ năng lực xử lý Lĩnh vực/Chuyên môn của Ticket trong nhóm được chọn.` };
      }
    }

    return { allowed: true };
  }

  private list(value: string | undefined, name: string): string {
    if (!value) throw new Error(`${name} is not configured.`);
    return value;
  }

  private email(value: unknown): string {
    return typeof value === "string" ? value.trim().toLowerCase() : "";
  }
}
