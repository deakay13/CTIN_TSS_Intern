import { ITeamScopeRepository } from '../repositories/ITeamScopeRepository';
import { ISupportTeamRepository } from '../repositories/ISupportTeamRepository';
import { ITeamScope, SCOPE_TYPE_LABELS } from '../domain/models/TeamScope';
import { ITicketRoutingContext, ITeamRoutingResult } from '../domain/models/RoutingContext';
import { TeamScopeMatcher, ISupportTeamSimple } from '../domain/policies/TeamScopeMatcher';
import { RoutingConflictDetector } from '../domain/policies/RoutingConflictDetector';
import { RoutingPriorityPolicy } from '../domain/policies/RoutingPriorityPolicy';
import { normalizeTeamRegionKey } from '../constants';
import type { IRoutingSuggestionProvider } from './IRoutingSuggestionProvider';
import { TeamScopeReferenceService } from './TeamScopeReferenceService';

type ITeamScopeConflictCandidate = Omit<ITeamScope, 'id' | 'priority'> & {
  priority?: number;
};

export class RoutingService implements IRoutingSuggestionProvider {
  constructor(
    private scopeRepo: ITeamScopeRepository,
    private teamRepo: ISupportTeamRepository,
    private readonly referenceService?: TeamScopeReferenceService,
  ) {}

  public async suggestTeamForTicket(context: ITicketRoutingContext): Promise<ITeamRoutingResult> {
    const teams = await this.teamRepo.getAllTeams();
    const simpleTeams: ISupportTeamSimple[] = teams.map(t => ({
      id: t.id,
      teamCode: t.teamCode,
      teamName: t.teamName,
      isActive: t.status === 'Active'
    }));

    const scopes = await this.scopeRepo.getActiveTeamScopes();
    const rankedTeams = TeamScopeMatcher.matchAndRankTeams(simpleTeams, scopes, context);
    return RoutingConflictDetector.evaluateRoutingResult(rankedTeams);
  }

  public async getActiveTeamScopes(): Promise<ITeamScope[]> {
    return this.scopeRepo.getActiveTeamScopes();
  }

  public async getTeamScopes(teamId: string): Promise<ITeamScope[]> {
    return await this.scopeRepo.getScopesByTeamId(teamId);
  }

  public async addTeamScope(scope: Omit<ITeamScope, 'id'>): Promise<ITeamScope> {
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
      return this.scopeValuesEqual(s.scopeType, s.scopeValueKey, scope.scopeValueKey);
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

    if (scope.scopeType === 'Specialization' || scope.scopeType === 'Technology') {
      if (!shouldValidateTaxonomy) {
        return scope;
      }
      if (!this.referenceService) {
        throw new Error('Chưa cấu hình danh mục ADM để kiểm tra Chuyên môn/Công nghệ.');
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
}
