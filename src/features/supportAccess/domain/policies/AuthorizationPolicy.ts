import { EffectiveDataScopeExpression } from '../models';

export interface TicketEntitySample {
  id: number | string;
  region?: string;
  projectId?: string;
  customerId?: string;
  createdBy?: string;
  assignee?: string;
  participants?: string[];
}

export class AuthorizationPolicy {
  public isEntityAllowed(
    entity: TicketEntitySample,
    effectiveScope: EffectiveDataScopeExpression,
    currentUserEmail: string
  ): boolean {
    if (effectiveScope.isSystemAdmin || effectiveScope.all) {
      return true;
    }

    const normalizedUser = (currentUserEmail || '').trim().toLowerCase();

    // Keyed Scopes: Region, Project, Customer
    if (effectiveScope.keyedScopes.Region && entity.region) {
      if (effectiveScope.keyedScopes.Region.includes(entity.region)) {
        return true;
      }
    }

    if (effectiveScope.keyedScopes.Project && entity.projectId) {
      if (effectiveScope.keyedScopes.Project.includes(entity.projectId)) {
        return true;
      }
    }

    if (effectiveScope.keyedScopes.Customer && entity.customerId) {
      if (effectiveScope.keyedScopes.Customer.includes(entity.customerId)) {
        return true;
      }
    }

    // Dynamic Scopes
    if (effectiveScope.dynamicScopes.includes('Own') && entity.createdBy) {
      if (entity.createdBy.trim().toLowerCase() === normalizedUser) {
        return true;
      }
    }

    if (effectiveScope.dynamicScopes.includes('Assigned') && entity.assignee) {
      if (entity.assignee.trim().toLowerCase() === normalizedUser) {
        return true;
      }
    }

    if (
      effectiveScope.dynamicScopes.includes('Participating') &&
      Array.isArray(entity.participants)
    ) {
      const match = entity.participants.some(
        p => (p || '').trim().toLowerCase() === normalizedUser
      );
      if (match) {
        return true;
      }
    }

    return false;
  }
}
