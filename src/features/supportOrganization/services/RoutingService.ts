import { ITeamScopeRepository } from '../repositories/ITeamScopeRepository';
import { ISupportTeamRepository } from '../repositories/ISupportTeamRepository';
import { ITeamScope, SCOPE_TYPE_LABELS } from '../domain/models/TeamScope';
import { ITicketRoutingContext, ITeamRoutingResult } from '../domain/models/RoutingContext';
import { TeamScopeMatcher, ISupportTeamSimple } from '../domain/policies/TeamScopeMatcher';
import { RoutingConflictDetector } from '../domain/policies/RoutingConflictDetector';
import { RoutingPriorityPolicy } from '../domain/policies/RoutingPriorityPolicy';
import type { IRoutingSuggestionProvider } from './IRoutingSuggestionProvider';

type ITeamScopeConflictCandidate = Omit<ITeamScope, 'id' | 'priority'> & {
  priority?: number;
};

export class RoutingService implements IRoutingSuggestionProvider {
  constructor(
    private scopeRepo: ITeamScopeRepository,
    private teamRepo: ISupportTeamRepository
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
    RoutingPriorityPolicy.assertValid(scope.priority);
    const conflictResult = await this.validateScopeConflict(scope);
    if (conflictResult.hasConflict) {
      throw new Error(conflictResult.message || 'Phát hiện xung đột scope.');
    }
    return await this.scopeRepo.addScope(scope);
  }

  public async updateTeamScope(id: string, scope: Partial<ITeamScope>): Promise<ITeamScope> {
    if (scope.priority !== undefined) {
      RoutingPriorityPolicy.assertValid(scope.priority);
    }

    if (scope.teamId && scope.scopeType) {
      const scopeToValidate: ITeamScopeConflictCandidate = {
        teamId: scope.teamId,
        teamCode: scope.teamCode || scope.teamId,
        scopeType: scope.scopeType,
        scopeValueKey: scope.scopeValueKey,
        isActive: scope.isActive !== false,
      };
      const conflictResult = await this.validateScopeConflict(scopeToValidate, id);
      if (conflictResult.hasConflict) {
        throw new Error(conflictResult.message || 'Phát hiện xung đột scope.');
      }
    }
    return await this.scopeRepo.updateScope(id, scope);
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
      (
        s.scopeType === 'Default' || 
        (!!s.scopeValueKey && !!scope.scopeValueKey && s.scopeValueKey.toLowerCase() === scope.scopeValueKey.toLowerCase())
      )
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
      return (
        !!s.scopeValueKey &&
        !!scope.scopeValueKey &&
        s.scopeValueKey.toLowerCase() === scope.scopeValueKey.toLowerCase()
      );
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
}
