import { normalizeTeamRegionKey } from '../../constants';
import type { ISupportTeam } from '../models/SupportTeam';
import type { ITicketRoutingContext } from '../models/RoutingContext';
import type { ITeamScopeTaxonomySnapshot } from '../models/TeamScopeReference';

export interface IResolvedTeamRoutingContext {
  readonly region: string;
  readonly projectKey?: string;
  readonly domainId: number;
  readonly domainCode: string;
  readonly domainName: string;
  /** Absent when the user selects Domain only without narrowing to a Specialization. */
  readonly specializationId?: number;
  readonly specializationCode?: string;
  readonly specializationName?: string;
  /** Optional technology used only for team-scope ranking; never proves employee expertise. */
  readonly technologyKey?: string;
}

export interface ITeamRoutingEligibilityDecision {
  readonly eligible: boolean;
  readonly matchReasons: readonly string[];
  readonly reason?: string;
}

const normalizeCode = (value?: string): string => (value || '').trim().toUpperCase();

export class TeamRoutingProfilePolicy {
  /**
   * Resolves the Ticket taxonomy context. Domain + Region are required.
   * Specialization is optional; when supplied it must belong to the Domain.
   * Technology is optional; when supplied it must exist and belong to the
   * selected Specialization and Domain.
   */
  public static resolveContext(
    context: ITicketRoutingContext,
    taxonomy: ITeamScopeTaxonomySnapshot,
  ): { value?: IResolvedTeamRoutingContext; error?: string } {
    const region = normalizeTeamRegionKey(context.region);
    const projectKey = context.projectKey?.trim() || undefined;
    const domainCode = normalizeCode(context.domainKey);
    const specializationCode = normalizeCode(context.specializationKey);
    const technologyKey = normalizeCode(context.technologyKey) || undefined;

    if (!region || !domainCode) {
      return { error: 'Ticket phải có đủ Khu vực và Lĩnh vực trước khi định tuyến.' };
    }

    const domain = taxonomy.domains.find((item) => normalizeCode(item.key) === domainCode);
    if (!domain) {
      return { error: 'Lĩnh vực của Ticket không tồn tại hoặc đã ngừng hoạt động.' };
    }

    let specializationId: number | undefined;
    let specializationName: string | undefined;
    if (specializationCode) {
      const specialization = taxonomy.specializations.find(
        (item) => normalizeCode(item.key) === specializationCode,
      );
      if (!specialization) {
        return { error: 'Chuyên môn của Ticket không tồn tại hoặc đã ngừng hoạt động.' };
      }
      if (specialization.domainId !== domain.id) {
        return { error: 'Chuyên môn của Ticket không thuộc Lĩnh vực đã chọn.' };
      }
      specializationId = specialization.id;
      specializationName = specialization.text;
    }

    if (technologyKey) {
      if (!specializationCode) {
        return { error: 'Vui lòng chọn Chuyên môn trước khi chọn Công nghệ.' };
      }
      const normalizedTechKey = normalizeCode(technologyKey);
      const tech = taxonomy.technologies.find((item) => normalizeCode(item.key) === normalizedTechKey);
      if (!tech) {
        return { error: 'Công nghệ đã chọn không tồn tại hoặc đã ngừng hoạt động.' };
      }
      if (normalizeCode(tech.domainCode) !== domainCode) {
        return { error: 'Công nghệ đã chọn không thuộc Lĩnh vực đã chọn.' };
      }
      if (tech.specializationId !== specializationId) {
        return { error: 'Công nghệ đã chọn không thuộc Chuyên môn đã chọn.' };
      }
    }

    return {
      value: {
        region,
        projectKey,
        domainId: domain.id,
        domainCode,
        domainName: domain.text,
        specializationId,
        specializationCode: specializationCode || undefined,
        specializationName,
        technologyKey,
      },
    };
  }

  /**
   * A team contributes its active status at team level. The actual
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

    const matchReasons: string[] = [
      'Phạm vi Khu vực/Lĩnh vực/Chuyên môn/Dự án được suy ra từ ma trận năng lực thành viên.',
    ];
    if (context.specializationCode && context.specializationName) {
      matchReasons.push(`Cần thành viên có Chuyên môn: ${context.specializationCode} · ${context.specializationName}`);
    } else {
      matchReasons.push(`Cần thành viên có năng lực thuộc Lĩnh vực: ${context.domainCode} · ${context.domainName}`);
    }

    return { eligible: true, matchReasons };
  }
}
