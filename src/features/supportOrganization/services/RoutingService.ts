import { ITeamScopeRepository } from '../repositories/ITeamScopeRepository';
import { ISupportTeamRepository } from '../repositories/ISupportTeamRepository';
import { ITeamScope, SCOPE_TYPE_LABELS } from '../domain/models/TeamScope';
import { ITicketRoutingContext, ITeamMatchScore, ITeamRoutingResult } from '../domain/models/RoutingContext';
import { TeamScopeMatcher, ISupportTeamSimple } from '../domain/policies/TeamScopeMatcher';
import { RoutingConflictDetector } from '../domain/policies/RoutingConflictDetector';
import { RoutingPriorityPolicy } from '../domain/policies/RoutingPriorityPolicy';
import { normalizeTeamRegionKey } from '../constants';
import type { IRoutingSuggestionProvider } from './IRoutingSuggestionProvider';
import { TeamScopeReferenceService } from './TeamScopeReferenceService';
import { TeamRoutingProfilePolicy } from '../domain/policies/TeamRoutingProfilePolicy';
import { TeamMemberRoutingPolicy } from '../domain/policies/TeamMemberRoutingPolicy';
import type { ITeamRoutingCapabilityGateway } from './TeamRoutingCapabilityGateway';
import type { ITeamScopeTaxonomySnapshot } from '../domain/models/TeamScopeReference';

type ITeamScopeConflictCandidate = Omit<ITeamScope, 'id' | 'priority'> & {
  priority?: number;
};

export class RoutingService implements IRoutingSuggestionProvider {
  constructor(
    private scopeRepo: ITeamScopeRepository,
    private teamRepo: ISupportTeamRepository,
    private readonly referenceService?: TeamScopeReferenceService,
    private readonly capabilityGateway?: ITeamRoutingCapabilityGateway,
  ) {}

  public async suggestTeamForTicket(context: ITicketRoutingContext): Promise<ITeamRoutingResult> {
    const [teams, scopes] = await Promise.all([
      this.teamRepo.getAllTeams(),
      this.scopeRepo.getActiveTeamScopes(),
    ]);
    // Domain scopes are legacy group-profile data. Team coverage is now
    // derived from active member capabilities, so they must not influence
    // current ranking even if old records still exist in SharePoint.
    const routingScopes = scopes.filter((scope) => scope.scopeType !== 'Domain');

    const usesCapabilityRouting = Boolean(context.domainKey || context.specializationKey);
    let eligibleTeamIds: Set<string> | undefined;
    const capabilityReasons = new Map<string, readonly string[]>();

    if (usesCapabilityRouting) {
      if (!this.referenceService) {
        return this.manualResult('Chưa cấu hình danh mục ADM để kiểm tra Lĩnh vực và Chuyên môn.');
      }

      const taxonomy = await this.referenceService.loadTaxonomy();
      const resolvedContext = TeamRoutingProfilePolicy.resolveContext(context, taxonomy);
      if (!resolvedContext.value) {
        return this.manualResult(resolvedContext.error || 'Ngữ cảnh định tuyến chưa hợp lệ.');
      }

      eligibleTeamIds = new Set<string>();
      if (!this.capabilityGateway) {
        return this.manualResult('Chưa cấu hình nguồn năng lực nhân sự để kiểm tra Chuyên môn Ticket.');
      }
      const capabilityData = await this.capabilityGateway.getSnapshot();
      teams.forEach((team) => {
        const decision = TeamRoutingProfilePolicy.evaluate(
          team,
          routingScopes,
          taxonomy,
          resolvedContext.value!,
        );
        if (decision.eligible) {
          const memberDecision = TeamMemberRoutingPolicy.evaluate(
            team,
            capabilityData.members,
            capabilityData.employees,
            capabilityData.capabilitySnapshot,
            resolvedContext.value!,
          );
          if (memberDecision.eligible) {
            eligibleTeamIds!.add(team.id);
            capabilityReasons.set(team.id, [
              ...decision.matchReasons,
              `Có ${memberDecision.eligibleMemberCount} nhân sự phù hợp ${resolvedContext.value.specializationId !== undefined ? 'Chuyên môn' : 'Lĩnh vực'} của phiếu.`,
            ]);
          }
        }
      });

      if (eligibleTeamIds.size === 0) {
        return this.manualResult('Không tìm thấy nhóm đang hoạt động có nhân sự đủ năng lực theo lĩnh vực, chuyên môn đã chọn, khu vực và dự án của phiếu.');
      }

      const eligibleMemberIdsByTeam = new Map<string, readonly string[]>();
      const eligibleMemberCountsByTeam = new Map<string, number>();
      for (const team of teams) {
        if (!eligibleTeamIds.has(team.id)) continue;
        const decision = TeamRoutingProfilePolicy.evaluate(
          team,
          routingScopes,
          taxonomy,
          resolvedContext.value!,
        );
        if (!decision.eligible) continue;
        const memberDecision = TeamMemberRoutingPolicy.evaluate(
          team,
          capabilityData.members,
          capabilityData.employees,
          capabilityData.capabilitySnapshot,
          resolvedContext.value!,
        );
        eligibleMemberIdsByTeam.set(team.id, memberDecision.eligibleMemberIds);
        eligibleMemberCountsByTeam.set(team.id, memberDecision.eligibleMemberCount);
      }

      const rankedTeams = TeamScopeMatcher.matchAndRankTeams(
        teams.map(t => ({
          id: t.id,
          teamCode: t.teamCode,
          teamName: t.teamName,
          isActive: t.status === 'Active' && eligibleTeamIds!.has(t.id),
        })),
        routingScopes,
        context,
      );

      const rankedTeamIds = new Set(rankedTeams.map((team) => team.teamId));
      const capabilityOnlyTeams: ITeamMatchScore[] = teams
        .filter((team) => eligibleTeamIds!.has(team.id) && !rankedTeamIds.has(team.id))
        .map((team) => ({
          teamId: team.id,
          teamCode: team.teamCode,
          teamName: team.teamName,
          totalScore: 0,
          highestPriority: Number.MAX_SAFE_INTEGER,
          precedenceRank: Number.MAX_SAFE_INTEGER,
          matchedScopes: [],
          matchReasons: ['Phạm vi hiệu lực từ ma trận năng lực thành viên.'],
        }));
      const rankedWithCapabilityFallbacks = [...rankedTeams, ...capabilityOnlyTeams]
        .sort((left, right) => this.compareRoutingMatches(left, right));
      rankedWithCapabilityFallbacks.forEach((team) => {
        team.eligibleMemberIds = [...(eligibleMemberIdsByTeam.get(team.teamId) || [])];
        team.eligibleMemberCount = eligibleMemberCountsByTeam.get(team.teamId) || 0;
        const reasons = capabilityReasons.get(team.teamId) || [];
        team.matchReasons = [
          ...reasons,
          ...team.matchReasons.filter((reason) => !reason.startsWith('Khớp Chuyên môn:')),
        ];
      });
      return RoutingConflictDetector.evaluateRoutingResult(rankedWithCapabilityFallbacks);
    }

    const simpleTeams: ISupportTeamSimple[] = teams.map(t => ({
      id: t.id,
      teamCode: t.teamCode,
      teamName: t.teamName,
      isActive: t.status === 'Active' && (!eligibleTeamIds || eligibleTeamIds.has(t.id))
    }));

    const rankedTeams = TeamScopeMatcher.matchAndRankTeams(simpleTeams, routingScopes, context);
    return RoutingConflictDetector.evaluateRoutingResult(rankedTeams);
  }

  private compareRoutingMatches(left: ITeamMatchScore, right: ITeamMatchScore): number {
    if (left.highestPriority !== right.highestPriority) {
      return left.highestPriority - right.highestPriority;
    }
    if ((left.precedenceRank ?? Number.MAX_SAFE_INTEGER) !== (right.precedenceRank ?? Number.MAX_SAFE_INTEGER)) {
      return (left.precedenceRank ?? Number.MAX_SAFE_INTEGER) - (right.precedenceRank ?? Number.MAX_SAFE_INTEGER);
    }
    return left.teamCode.localeCompare(right.teamCode);
  }

  public async getActiveTeamScopes(): Promise<ITeamScope[]> {
    return this.scopeRepo.getActiveTeamScopes();
  }

  public async getAssignmentCandidates(context: ITicketRoutingContext) {
    if (!this.capabilityGateway) throw new Error('Chưa cấu hình nguồn năng lực nhân sự.');
    const [teams, data] = await Promise.all([
      this.teamRepo.getAllTeams(), this.capabilityGateway.getSnapshot(true),
    ]);
    return teams.flatMap((team) => TeamMemberRoutingPolicy.listAssignmentCandidates(
      team, data.members, data.employees, data.capabilitySnapshot, context,
    ));
  }

  /** Read-only taxonomy boundary for consumers such as the TKT assignment UI. */
  public async getActiveRoutingTaxonomy(): Promise<ITeamScopeTaxonomySnapshot> {
    if (!this.referenceService) {
      throw new Error('Chưa cấu hình danh mục ADM để tải Lĩnh vực và Chuyên môn.');
    }
    return this.referenceService.loadTaxonomy();
  }

  public async getTeamScopes(teamId: string): Promise<ITeamScope[]> {
    return await this.scopeRepo.getScopesByTeamId(teamId);
  }

  public async addTeamScope(scope: Omit<ITeamScope, 'id'>): Promise<ITeamScope> {
    this.assertSupplementalScopeType(scope.scopeType);
    const normalizedScope = await this.normalizeScope(scope);
    RoutingPriorityPolicy.assertValid(normalizedScope.priority);
    const conflictResult = await this.validateScopeConflict(normalizedScope);
    if (conflictResult.hasConflict) {
      throw new Error(conflictResult.message || 'Phát hiện xung đột scope.');
    }
    return await this.scopeRepo.addScope(normalizedScope);
  }

  public async updateTeamScope(id: string, scope: Partial<ITeamScope>): Promise<ITeamScope> {
    const existingScope = await this.scopeRepo.getScopeById(id);
    if (!existingScope) {
      throw new Error(`Không tìm thấy Team Scope id=${id}.`);
    }
    this.assertSupplementalScopeType(scope.scopeType || existingScope.scopeType);
    const normalizedScope = await this.normalizeScope(
      { ...existingScope, ...scope },
      scope.scopeType !== undefined || scope.scopeValueKey !== undefined,
    );
    if (normalizedScope.priority !== undefined) {
      RoutingPriorityPolicy.assertValid(normalizedScope.priority);
    }

    if (normalizedScope.teamId && normalizedScope.scopeType) {
      const scopeToValidate: ITeamScopeConflictCandidate = {
        teamId: normalizedScope.teamId,
        teamCode: normalizedScope.teamCode || normalizedScope.teamId,
        scopeType: normalizedScope.scopeType,
        scopeValueKey: normalizedScope.scopeValueKey,
        priority: normalizedScope.priority,
        isActive: normalizedScope.isActive !== false,
      };
      const conflictResult = await this.validateScopeConflict(scopeToValidate, id);
      if (conflictResult.hasConflict) {
        throw new Error(conflictResult.message || 'Phát hiện xung đột scope.');
      }
    }
    return await this.scopeRepo.updateScope(id, normalizedScope);
  }

  public async deleteTeamScope(id: string): Promise<boolean> {
    return await this.scopeRepo.deleteScope(id);
  }

  public async validateScopeConflict(scope: ITeamScopeConflictCandidate, currentScopeId?: string): Promise<{ hasConflict: boolean; message?: string }> {
    const isActive = scope.isActive !== false;
    if (!isActive) {
      return { hasConflict: false };
    }

    const activeScopes = await this.scopeRepo.getActiveTeamScopes();

    // 1. Kiểm tra trùng lặp trong CÙNG MỘT nhóm
    const duplicateInSameTeam = activeScopes.find(s => 
      (!currentScopeId || s.id !== currentScopeId) &&
      s.teamId === scope.teamId &&
        s.scopeType === scope.scopeType &&
        (s.scopeType === 'Default' || this.scopeValuesEqual(s.scopeType, s.scopeValueKey, scope.scopeValueKey))
    );

    if (duplicateInSameTeam) {
      if (scope.scopeType === 'Default') {
        return {
          hasConflict: true,
          message: 'Nhóm này đã có quy tắc Mặc định. Vui lòng không thêm trùng lặp.'
        };
      }
      const typeLabel = SCOPE_TYPE_LABELS[scope.scopeType] || scope.scopeType;
      return {
        hasConflict: true,
        message: `Nhóm này đã có quy tắc ${typeLabel} (${scope.scopeValueKey}). Vui lòng không thêm trùng lặp.`
      };
    }

    // 2. Kiểm tra xung đột GIỮA CÁC nhóm (bỏ qua Default)
    if (scope.scopeType === 'Default') {
      return { hasConflict: false };
    }

    const isTechnicalScopeType = scope.scopeType === 'Technology'
      || scope.scopeType === 'Specialization'
      || scope.scopeType === 'DomainRouting';
    const teamsById = isTechnicalScopeType
      ? new Map((await this.teamRepo.getAllTeams()).map((team) => [team.id, team]))
      : undefined;

    const crossTeamConflict = activeScopes.find(s => {
      if (currentScopeId && s.id === currentScopeId) {
        return false;
      }
      if (s.teamId === scope.teamId) {
        return false;
      }
      if (s.scopeType !== scope.scopeType) {
        return false;
      }
      // Domain is a legacy team profile and can legitimately be shared by
      // teams in the same region; ranking rules decide between those teams
      // later. This branch stays unreachable via write APIs because
      // assertSupplementalScopeType blocks Domain writes, but is preserved
      // for legacy-model compatibility.
      if (scope.scopeType === 'Domain') {
        return false;
      }
      if (!this.scopeValuesEqual(s.scopeType, s.scopeValueKey, scope.scopeValueKey)) {
        return false;
      }

      // Technical rules (Technology/Specialization/DomainRouting) may be
      // duplicated across teams as long as their Priority differs; ranking
      // then decides between them instead of blocking the save outright.
      if (isTechnicalScopeType && teamsById) {
        const existingTeam = teamsById.get(s.teamId);
        const candidateTeam = teamsById.get(scope.teamId);
        if (existingTeam && candidateTeam) {
          if (scope.priority !== undefined && s.priority !== scope.priority) return false;
        }
      }

      return true;
    });

    if (crossTeamConflict) {
      const typeLabel = SCOPE_TYPE_LABELS[scope.scopeType] || scope.scopeType;
      return {
        hasConflict: true,
        message: `Phát hiện xung đột phạm vi: Đội ${crossTeamConflict.teamCode || crossTeamConflict.teamId} đã sở hữu quy tắc ${typeLabel}${scope.scopeValueKey ? ' (' + scope.scopeValueKey + ')' : ''}.`
      };
    }

    return { hasConflict: false };
  }

  private async normalizeScope<T extends Partial<ITeamScope>>(
    scope: T,
    shouldValidateTaxonomy: boolean = true,
  ): Promise<T> {
    if (!scope.scopeType) {
      return scope;
    }

    if (
      scope.scopeType === 'Domain' || scope.scopeType === 'DomainRouting' ||
      scope.scopeType === 'Specialization' || scope.scopeType === 'Technology'
    ) {
      if (!shouldValidateTaxonomy) {
        return scope;
      }
      if (!this.referenceService) {
        throw new Error('Chưa cấu hình danh mục ADM để kiểm tra Lĩnh vực/Chuyên môn/Công nghệ.');
      }
      const scopeValueKey = await this.referenceService.canonicalizeScopeValue(
        scope.scopeType,
        scope.scopeValueKey,
      );
      return { ...scope, scopeValueKey };
    }

    if (scope.scopeType === 'Region' && scope.scopeValueKey) {
      return {
        ...scope,
        scopeValueKey: normalizeTeamRegionKey(scope.scopeValueKey),
      };
    }

    if (scope.scopeType === 'Default') {
      return { ...scope, scopeValueKey: undefined };
    }

    return scope;
  }

  private assertSupplementalScopeType(scopeType?: ITeamScope['scopeType']): void {
    if (scopeType === 'Domain') {
      throw new Error('Không thể tạo hoặc cập nhật phạm vi Lĩnh vực. Lĩnh vực được đối chiếu từ Chuyên môn trong ma trận năng lực thành viên.');
    }
  }

  private scopeValuesEqual(
    scopeType: ITeamScope['scopeType'],
    first?: string,
    second?: string,
  ): boolean {
    if (!first || !second) return false;
    if (scopeType === 'Region') {
      return normalizeTeamRegionKey(first) === normalizeTeamRegionKey(second);
    }
    return first.toLowerCase() === second.toLowerCase();
  }

  private manualResult(reason: string): ITeamRoutingResult {
    return {
      rankedTeams: [],
      isConflict: false,
      requiresManualDispatch: true,
      conflictReason: reason,
    };
  }

}
