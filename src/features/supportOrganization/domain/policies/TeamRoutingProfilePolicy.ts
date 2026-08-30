import { TEAM_REGIONS, normalizeTeamRegionKey } from '../../constants';
import type { ISupportTeam } from '../models/SupportTeam';
import type { ITicketRoutingContext } from '../models/RoutingContext';
import type { ITeamScopeTaxonomySnapshot } from '../models/TeamScopeReference';

export interface IResolvedTeamRoutingContext {
  readonly region: string;
  readonly projectKey?: string;
  readonly domainId: number;
  readonly domainCode: string;
  readonly domainName: string;
  readonly specializationId: number;
  readonly specializationCode: string;
  readonly specializationName: string;
}

export interface ITeamRoutingEligibilityDecision {
  readonly eligible: boolean;
  readonly matchReasons: readonly string[];
  readonly reason?: string;
}

const normalizeCode = (value?: string): string => (value || '').trim().toUpperCase();

export class TeamRoutingProfilePolicy {
  /**
   * Resolves the Ticket taxonomy context. A team's Domain is intentionally
   * not involved here: Domain remains the parent of the Ticket
   * Specialization and the employee capability record.
   */
  public static resolveContext(
    context: ITicketRoutingContext,
    taxonomy: ITeamScopeTaxonomySnapshot,
  ): { value?: IResolvedTeamRoutingContext; error?: string } {
    const region = normalizeTeamRegionKey(context.region);
    const projectKey = context.projectKey?.trim() || undefined;
    const domainCode = normalizeCode(context.domainKey);
    const specializationCode = normalizeCode(context.specializationKey);

    if (!region || !domainCode || !specializationCode) {
      return { error: 'Ticket phải có đủ Khu vực, Lĩnh vực và Chuyên môn trước khi định tuyến.' };
    }

    const domain = taxonomy.domains.find((item) => normalizeCode(item.key) === domainCode);
    const specialization = taxonomy.specializations.find(
      (item) => normalizeCode(item.key) === specializationCode,
    );
    if (!domain || !specialization) {
      return { error: 'Lĩnh vực hoặc Chuyên môn của Ticket không tồn tại hoặc đã ngừng hoạt động.' };
    }
    if (specialization.domainId !== domain.id) {
      return { error: 'Chuyên môn của Ticket không thuộc Lĩnh vực đã chọn.' };
    }

    return {
      value: {
        region,
        projectKey,
        domainId: domain.id,
        domainCode,
        domainName: domain.text,
        specializationId: specialization.id,
        specializationCode,
        specializationName: specialization.text,
      },
    };
  }

  /**
   * A team contributes only its Region at team level. The actual
   * Domain/Specialization/Project coverage is evaluated against the active
   * capabilities of the team's active members by TeamMemberRoutingPolicy.
   * The unused arguments remain in the signature so callers can migrate
   * without coupling this policy to Team Scope storage.
   */
  public static evaluate(
    team: ISupportTeam,
    _scopes: unknown,
    _taxonomy: unknown,
    context: IResolvedTeamRoutingContext,
  ): ITeamRoutingEligibilityDecision {
    if (team.status !== 'Active') {
      return { eligible: false, matchReasons: [], reason: 'Nhóm đã ngừng hoạt động.' };
    }

    const teamRegion = normalizeTeamRegionKey(team.region);
    const regionMatches = teamRegion === TEAM_REGIONS.ALL || teamRegion === context.region;
    if (!regionMatches) {
      return { eligible: false, matchReasons: [], reason: 'Khu vực của Nhóm không khớp Ticket.' };
    }

    return {
      eligible: true,
      matchReasons: [
        `Khớp Khu vực: ${team.region}`,
        'Phạm vi Lĩnh vực/Chuyên môn/Dự án được suy ra từ ma trận năng lực thành viên.',
        `Cần thành viên có Chuyên môn: ${context.specializationCode} · ${context.specializationName}`,
      ],
    };
  }
}
