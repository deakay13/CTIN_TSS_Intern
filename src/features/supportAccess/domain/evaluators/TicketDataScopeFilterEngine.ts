import { EffectiveDataScopeExpression } from '../models';

export interface ITicketSimple {
  id: string;
  ticketNumber: string;
  region?: string;
  projectKey?: string;
  customerKey?: string;
  technologyKey?: string;
  createdById?: string;
  assignedToId?: string;
  assignedTeamCode?: string;
  participantEmails?: string[];
}

export interface IUserRoutingContext {
  userId: string;
  userEmail: string;
  teamCodes: string[];
}

export class TicketDataScopeFilterEngine {
  public static matchesTicket(
    ticket: ITicketSimple,
    userContext: IUserRoutingContext,
    scope: EffectiveDataScopeExpression
  ): boolean {
    if (scope.isSystemAdmin || scope.all) {
      return true;
    }

    const { keyedScopes, dynamicScopes } = scope;

    if (keyedScopes.Region && ticket.region && keyedScopes.Region.some(r => r.toLowerCase() === ticket.region?.toLowerCase())) {
      return true;
    }

    if (keyedScopes.Team && ticket.assignedTeamCode && keyedScopes.Team.some(t => t.toLowerCase() === ticket.assignedTeamCode?.toLowerCase())) {
      return true;
    }

    if (keyedScopes.Project && ticket.projectKey && keyedScopes.Project.some(p => p.toLowerCase() === ticket.projectKey?.toLowerCase())) {
      return true;
    }

    if (keyedScopes.Customer && ticket.customerKey && keyedScopes.Customer.some(c => c.toLowerCase() === ticket.customerKey?.toLowerCase())) {
      return true;
    }

    if (keyedScopes.Technology && ticket.technologyKey && keyedScopes.Technology.some(t => t.toLowerCase() === ticket.technologyKey?.toLowerCase())) {
      return true;
    }

    if (dynamicScopes.includes('Own')) {
      if (ticket.createdById && ticket.createdById.toLowerCase() === userContext.userEmail.toLowerCase()) {
        return true;
      }
    }

    if (dynamicScopes.includes('Assigned')) {
      if (ticket.assignedToId && ticket.assignedToId.toLowerCase() === userContext.userEmail.toLowerCase()) {
        return true;
      }
      if (ticket.assignedTeamCode && userContext.teamCodes.some(tc => tc.toLowerCase() === ticket.assignedTeamCode?.toLowerCase())) {
        return true;
      }
    }

    if (dynamicScopes.includes('Participating')) {
      if (ticket.participantEmails && ticket.participantEmails.some(pe => pe.toLowerCase() === userContext.userEmail.toLowerCase())) {
        return true;
      }
    }

    return false;
  }

  public static buildODataFilter(
    userContext: IUserRoutingContext,
    scope: EffectiveDataScopeExpression
  ): string {
    if (scope.isSystemAdmin || scope.all) {
      return '';
    }

    const clauses: string[] = [];
    const { keyedScopes, dynamicScopes } = scope;

    if (keyedScopes.Region && keyedScopes.Region.length > 0) {
      const regionFilter = keyedScopes.Region.map(r => `Region eq '${r}'`).join(' or ');
      clauses.push(`(${regionFilter})`);
    }

    if (keyedScopes.Team && keyedScopes.Team.length > 0) {
      const teamFilter = keyedScopes.Team.map(t => `AssignedTeamCode eq '${t}'`).join(' or ');
      clauses.push(`(${teamFilter})`);
    }

    if (keyedScopes.Project && keyedScopes.Project.length > 0) {
      const projFilter = keyedScopes.Project.map(p => `ProjectKey eq '${p}'`).join(' or ');
      clauses.push(`(${projFilter})`);
    }

    if (keyedScopes.Customer && keyedScopes.Customer.length > 0) {
      const custFilter = keyedScopes.Customer.map(c => `CustomerKey eq '${c}'`).join(' or ');
      clauses.push(`(${custFilter})`);
    }

    if (dynamicScopes.includes('Own')) {
      clauses.push(`(Author/EMail eq '${userContext.userEmail}')`);
    }

    if (dynamicScopes.includes('Assigned')) {
      const assignedClauses = [`AssignedTo/EMail eq '${userContext.userEmail}'`];
      for (const tc of userContext.teamCodes) {
        assignedClauses.push(`AssignedTeamCode eq '${tc}'`);
      }
      clauses.push(`(${assignedClauses.join(' or ')})`);
    }

    if (clauses.length === 0) {
      return 'Id eq -1';
    }

    return clauses.join(' or ');
  }
}
