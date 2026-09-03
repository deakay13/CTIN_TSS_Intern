import type {
  IRmaAuthorizationPort,
  IRmaEmployeeDirectoryPort,
  IRmaRecipientPort,
} from "@features/rma/contracts/IRmaIntegrationPorts";

type RmaRecipientResolution = Awaited<ReturnType<IRmaRecipientPort["resolve"]>>;

export interface IRmaTeamLeadCandidate {
  readonly principalType: "User" | "SupportTeam" | "M365Group";
  readonly email?: string;
  readonly active: boolean;
  readonly permissionSetCode: string;
  readonly teamRole?: string;
  readonly verifiedMail?: boolean;
}

export interface IRmaTeamLeadDirectorySource {
  listTeamLeadCandidates(assignedTeamKey?: string): Promise<readonly IRmaTeamLeadCandidate[]>;
}

/** Resolves RMA notification recipients without guessing group addresses. */
export class RmaDirectoryAdapter implements IRmaRecipientPort {
  public constructor(
    private readonly employees: IRmaEmployeeDirectoryPort,
    private readonly teamLeadSource: IRmaTeamLeadDirectorySource,
    private readonly authorization: IRmaAuthorizationPort,
  ) {}

  public async resolve(
    input: Parameters<IRmaRecipientPort["resolve"]>[0],
  ): Promise<RmaRecipientResolution> {
    const ownerEmails = await this.activeEmployeeEmails(input.ownerEmail);
    const oldOwnerEmails = await this.activeEmployeeEmails(input.oldOwnerEmail);
    const actorEmails = this.normalizedEmails(input.actorEmail);
    const teamLeadEmails: string[] = [];
    const candidates = await this.teamLeadSource.listTeamLeadCandidates(input.assignedTeamKey);

    for (const candidate of candidates) {
      const email = this.safeTeamLeadEmail(candidate);
      if (!email) continue;
      if (input.resource) {
        const allowed = await this.authorization.evaluate(email, "rma.read", input.resource);
        if (!allowed) continue;
      }
      teamLeadEmails.push(email);
    }

    return {
      ownerEmails,
      oldOwnerEmails,
      actorEmails,
      teamLeadEmails: this.unique(teamLeadEmails),
    };
  }

  private async activeEmployeeEmails(email?: string): Promise<readonly string[]> {
    const normalized = this.normalizedEmails(email);
    if (!normalized.length) return [];
    try {
      const employee = await this.employees.findByEmail(normalized[0]);
      if (employee && !employee.active) return [];
      return employee?.email ? this.normalizedEmails(employee.email) : normalized;
    } catch (_caught) {
      return normalized;
    }
  }

  private safeTeamLeadEmail(candidate: IRmaTeamLeadCandidate): string | undefined {
    if (!candidate.active || candidate.permissionSetCode !== "TKT_TEAM_LEAD") return undefined;
    const email = this.normalizedEmails(candidate.email)[0];
    if (!email) return undefined;
    if (candidate.principalType === "User") return email;
    if (candidate.principalType === "SupportTeam") {
      return candidate.teamRole === "Leader" || candidate.teamRole === "PrimaryLeader" ? email : undefined;
    }
    return candidate.verifiedMail === true ? email : undefined;
  }

  private normalizedEmails(value?: string): string[] {
    if (!value) return [];
    return this.unique(value
      .split(/[;,]/)
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean));
  }

  private unique(values: readonly string[]): string[] {
    return Array.from(new Set(values));
  }
}
