import { ITeamScopeRepository } from '../repositories/ITeamScopeRepository';
import { ISupportTeamRepository } from '../repositories/ISupportTeamRepository';
import { ITeamScope } from '../domain/models/TeamScope';
import { ITicketRoutingContext, ITeamRoutingResult } from '../domain/models/RoutingContext';
import { TeamScopeMatcher, ISupportTeamSimple } from '../domain/policies/TeamScopeMatcher';
import { RoutingConflictDetector } from '../domain/policies/RoutingConflictDetector';

export class RoutingService {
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

  public async getTeamScopes(teamId: string): Promise<ITeamScope[]> {
    return await this.scopeRepo.getScopesByTeamId(teamId);
  }

  public async addTeamScope(scope: Omit<ITeamScope, 'id'>): Promise<ITeamScope> {
    const conflictResult = await this.validateScopeConflict(scope);
    if (conflictResult.hasConflict) {
      throw new Error(conflictResult.message || 'Phát hiện xung đột scope.');
    }
    return await this.scopeRepo.addScope(scope);
  }

  public async updateTeamScope(id: string, scope: Partial<ITeamScope>): Promise<ITeamScope> {
    if (scope.teamId && scope.scopeType) {
      const scopeToValidate: Omit<ITeamScope, 'id'> = {
        teamId: scope.teamId,
        teamCode: scope.teamCode || scope.teamId,
        scopeType: scope.scopeType,
        scopeValueKey: scope.scopeValueKey,
        priority: scope.priority || 1,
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

  public async validateScopeConflict(scope: Omit<ITeamScope, 'id'>, currentScopeId?: string): Promise<{ hasConflict: boolean; message?: string }> {
    const isActive = scope.isActive !== false;
    if (!isActive) {
      return { hasConflict: false };
    }

    const activeScopes = await this.scopeRepo.getActiveTeamScopes();
    const conflictingScope = activeScopes.find(s => {
      if (currentScopeId && s.id === currentScopeId) {
        return false;
      }
      if (s.teamId === scope.teamId) {
        return false;
      }
      if (s.scopeType !== scope.scopeType) {
        return false;
      }
      if (scope.scopeType === 'Default') {
        return true;
      }
      return (
        !!s.scopeValueKey &&
        !!scope.scopeValueKey &&
        s.scopeValueKey.toLowerCase() === scope.scopeValueKey.toLowerCase()
      );
    });

    if (conflictingScope) {
      return {
        hasConflict: true,
        message: `Phát hiện xung đột scope: Đội ${conflictingScope.teamCode || conflictingScope.teamId} đã sở hữu Scope ${scope.scopeType}${scope.scopeValueKey ? ' (' + scope.scopeValueKey + ')' : ''}.`
      };
    }

    return { hasConflict: false };
  }
}
