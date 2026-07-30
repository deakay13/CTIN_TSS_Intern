import { PermissionAssignment, EffectiveDataScopeExpression } from '../../domain/models';
import { DataScopeEvaluator } from '../../domain/evaluators/DataScopeEvaluator';
import { TicketDataScopeFilterEngine, ITicketSimple, IUserRoutingContext } from '../../domain/evaluators/TicketDataScopeFilterEngine';

export class DataScopeManagerViewModel {
  public assignments: PermissionAssignment[] = [];
  public selectedUserContext: IUserRoutingContext = {
    userId: 'user1@ctin.vn',
    userEmail: 'user1@ctin.vn',
    teamCodes: ['TEAM_NORTH_TSS']
  };

  private evaluator: DataScopeEvaluator = new DataScopeEvaluator();

  public mockTickets: ITicketSimple[] = [
    { id: '1', ticketNumber: 'TKT-001', region: 'North', projectKey: 'PROJ-CRM', createdById: 'user1@ctin.vn' },
    { id: '2', ticketNumber: 'TKT-002', region: 'South', projectKey: 'PROJ-ERP', createdById: 'user2@ctin.vn' },
    { id: '3', ticketNumber: 'TKT-003', region: 'North', projectKey: 'PROJ-CRM', assignedTeamCode: 'TEAM_NORTH_TSS' }
  ];

  public getEffectiveScope(): EffectiveDataScopeExpression {
    return this.evaluator.evaluateScope(this.assignments);
  }

  public getFilteredTickets(): ITicketSimple[] {
    const scope = this.getEffectiveScope();
    return this.mockTickets.filter(t => TicketDataScopeFilterEngine.matchesTicket(t, this.selectedUserContext, scope));
  }

  public getODataFilterString(): string {
    const scope = this.getEffectiveScope();
    return TicketDataScopeFilterEngine.buildODataFilter(this.selectedUserContext, scope);
  }
}
