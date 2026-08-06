import type { EffectiveDataScopeExpression } from '../domain/models';
import { DATA_SCOPE_PREVIEW_FIELDS, DATA_SCOPE_PREVIEW_MAX_FILTER_VALUES } from '../config/dataScopePreviewSharePointSchema';

export interface IDataScopePreviewResolvedScope {
  customerIds: readonly number[];
  projectIds: readonly number[];
  teamIds: readonly number[];
  participantTicketIds: readonly number[];
}

export const escapeDataScopePreviewODataLiteral = (value: string): string => value.replace(/'/g, "''");

export class DataScopePreviewQueryBuilder {
  public ticket(
    effectiveScope: EffectiveDataScopeExpression,
    testUserEmail: string,
    resolved: IDataScopePreviewResolvedScope,
  ): string {
    if (!effectiveScope || typeof effectiveScope !== 'object') {
      throw new Error('DATA_SCOPE_PREVIEW_QUERY_INVALID');
    }
    if (effectiveScope.all || effectiveScope.isSystemAdmin) return 'Id gt 0';

    const filterValueCount =
      resolved.customerIds.length +
      resolved.projectIds.length +
      resolved.teamIds.length +
      resolved.participantTicketIds.length;
    if (filterValueCount > DATA_SCOPE_PREVIEW_MAX_FILTER_VALUES) {
      throw new Error('DATA_SCOPE_PREVIEW_FILTER_LIMIT');
    }

    const ticket = DATA_SCOPE_PREVIEW_FIELDS.ticket;
    const clauses = [
      this.numericGroup(ticket.customer, resolved.customerIds),
      this.numericGroup(ticket.project, resolved.projectIds),
      this.numericGroup(ticket.assignedTeam, resolved.teamIds),
      this.numericGroup(ticket.id, resolved.participantTicketIds),
      effectiveScope.dynamicScopes.includes('Own')
        ? `${ticket.author}/EMail eq '${escapeDataScopePreviewODataLiteral(testUserEmail)}'`
        : undefined,
      effectiveScope.dynamicScopes.includes('Assigned')
        ? `${ticket.primaryAssignee}/EMail eq '${escapeDataScopePreviewODataLiteral(testUserEmail)}'`
        : undefined,
    ].filter((clause): clause is string => Boolean(clause));

    if (clauses.length === 0) throw new Error('DATA_SCOPE_PREVIEW_QUERY_DENIED');
    return clauses.length === 1 ? clauses[0] : `(${clauses.join(' or ')})`;
  }

  public lookup(field: string, values: readonly string[]): string {
    const normalized = this.normalizedTextValues(values);
    if (normalized.length === 0) throw new Error('DATA_SCOPE_PREVIEW_QUERY_DENIED');
    const clauses = normalized.map((value) => `${field} eq '${escapeDataScopePreviewODataLiteral(value)}'`);
    return clauses.length === 1 ? clauses[0] : `(${clauses.join(' or ')})`;
  }

  private numericGroup(field: string, values: readonly number[]): string | undefined {
    const normalized = Array.from(new Set(values));
    if (normalized.length > DATA_SCOPE_PREVIEW_MAX_FILTER_VALUES) {
      throw new Error('DATA_SCOPE_PREVIEW_FILTER_LIMIT');
    }
    normalized.forEach((value) => {
      if (!Number.isInteger(value) || value <= 0) throw new Error('DATA_SCOPE_PREVIEW_QUERY_INVALID');
    });
    normalized.sort((left, right) => left - right);
    if (normalized.length === 0) return undefined;
    const clauses = normalized.map((value) => `${field} eq ${value}`);
    return clauses.length === 1 ? clauses[0] : `(${clauses.join(' or ')})`;
  }

  private normalizedTextValues(values: readonly string[]): string[] {
    const result = new Map<string, string>();
    values.forEach((value) => {
      if (typeof value !== 'string' || !value.trim()) throw new Error('DATA_SCOPE_PREVIEW_QUERY_INVALID');
      const trimmed = value.trim();
      result.set(trimmed.toLowerCase(), trimmed);
    });
    if (result.size > DATA_SCOPE_PREVIEW_MAX_FILTER_VALUES) {
      throw new Error('DATA_SCOPE_PREVIEW_FILTER_LIMIT');
    }
    return Array.from(result.values()).sort((left, right) => left.localeCompare(right));
  }
}
