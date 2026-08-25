import { ROUTING_SCOPE_PRECEDENCE } from '../../constants';
import { ITeamScope, ScopeType } from '../models/TeamScope';

export class TeamScopePrecedencePolicy {
  public static getRank(scopeType: ScopeType): number {
    return ROUTING_SCOPE_PRECEDENCE[scopeType];
  }

  public static getDecisiveScope(scopes: ReadonlyArray<ITeamScope>): ITeamScope {
    if (scopes.length === 0) {
      throw new Error('Không thể xác định phạm vi quyết định khi không có phạm vi khớp.');
    }

    return [...scopes].sort((first, second) => {
      if (first.priority !== second.priority) return first.priority - second.priority;

      const rankDifference = this.getRank(first.scopeType) - this.getRank(second.scopeType);
      if (rankDifference !== 0) return rankDifference;

      const typeDifference = first.scopeType.localeCompare(second.scopeType);
      if (typeDifference !== 0) return typeDifference;

      const valueDifference = (first.scopeValueKey || '').localeCompare(second.scopeValueKey || '');
      if (valueDifference !== 0) return valueDifference;

      return first.id.localeCompare(second.id);
    })[0];
  }
}
