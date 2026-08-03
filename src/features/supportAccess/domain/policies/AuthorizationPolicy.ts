import { EffectiveDataScopeExpression, IDataScopeResourceSnapshot } from '../models';

const equalsNormalized = (left?: string, right?: string): boolean =>
  Boolean(left && right && left.trim().toLowerCase() === right.trim().toLowerCase());

const includesNormalized = (values: string[] | undefined, candidate?: string): boolean =>
  Boolean(candidate && values?.some((value) => equalsNormalized(value, candidate)));

export class AuthorizationPolicy {
  public isResourceAllowed(
    resource: IDataScopeResourceSnapshot,
    effectiveScope: EffectiveDataScopeExpression,
    currentUserEmail: string
  ): boolean {
    if (effectiveScope.isSystemAdmin || effectiveScope.all) {
      return true;
    }

    if (includesNormalized(effectiveScope.keyedScopes.Region, resource.regionKey)) return true;
    if (includesNormalized(effectiveScope.keyedScopes.Team, resource.assignedTeamKey)) return true;
    if (includesNormalized(effectiveScope.keyedScopes.Project, resource.projectKey)) return true;
    if (includesNormalized(effectiveScope.keyedScopes.Customer, resource.customerKey)) return true;

    if (
      effectiveScope.dynamicScopes.includes('Own') &&
      equalsNormalized(resource.createdByEmail, currentUserEmail)
    ) {
      return true;
    }

    if (
      effectiveScope.dynamicScopes.includes('Assigned') &&
      equalsNormalized(resource.primaryAssigneeEmail, currentUserEmail)
    ) {
      return true;
    }

    if (
      effectiveScope.dynamicScopes.includes('Participating') &&
      resource.participantEmails?.some((email) => equalsNormalized(email, currentUserEmail))
    ) {
      return true;
    }

    return false;
  }
}
