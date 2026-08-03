import { EffectiveDataScopeExpression, IDataScopeResourceSnapshot } from '../models';
import { AuthorizationPolicy } from '../policies/AuthorizationPolicy';

export interface IDataScopePreviewTicket extends IDataScopeResourceSnapshot {
  ticketNumber: string;
}

export class TicketDataScopeFilterEngine {
  private static readonly policy = new AuthorizationPolicy();

  public static matchesTicket(
    ticket: IDataScopePreviewTicket,
    currentUserEmail: string,
    scope: EffectiveDataScopeExpression
  ): boolean {
    return TicketDataScopeFilterEngine.policy.isResourceAllowed(ticket, scope, currentUserEmail);
  }

  public static describeLogicalFilter(
    currentUserEmail: string,
    scope: EffectiveDataScopeExpression
  ): string {
    if (scope.isSystemAdmin || scope.all) {
      return 'ALL';
    }

    const clauses: string[] = [];
    Object.entries(scope.keyedScopes).forEach(([type, keys]) => {
      (keys || []).forEach((key) => clauses.push(`${type}=${key}`));
    });

    if (scope.dynamicScopes.includes('Own')) clauses.push(`Own=${currentUserEmail}`);
    if (scope.dynamicScopes.includes('Assigned')) clauses.push(`Assigned=${currentUserEmail}`);
    if (scope.dynamicScopes.includes('Participating')) clauses.push(`Participating=${currentUserEmail}`);

    return clauses.length ? clauses.join(' OR ') : 'DENY';
  }
}
