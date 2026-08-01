import { DataScopeEvaluationIssue, EffectiveDataScopeExpression, PermissionAssignment } from '../../domain/models';
import { DataScopeEvaluator } from '../../domain/evaluators/DataScopeEvaluator';
import { IDataScopePreviewTicket, TicketDataScopeFilterEngine } from '../../domain/evaluators/TicketDataScopeFilterEngine';

export class DataScopeManagerViewModel {
  public selectedUserContext = {
    userEmail: 'user1@ctin.vn',
  };

  private evaluator: DataScopeEvaluator = new DataScopeEvaluator();

  public mockTickets: IDataScopePreviewTicket[] = [
    {
      id: '1',
      ticketNumber: 'TKT-001',
      regionKey: 'North',
      projectKey: 'PROJ-CRM',
      customerKey: 'CTIN',
      createdByEmail: 'user1@ctin.vn',
      participantEmails: [],
    },
    {
      id: '2',
      ticketNumber: 'TKT-002',
      regionKey: 'South',
      projectKey: 'PROJ-ERP',
      customerKey: 'EVN',
      createdByEmail: 'user2@ctin.vn',
      primaryAssigneeEmail: 'user1@ctin.vn',
      participantEmails: [],
    },
    {
      id: '3',
      ticketNumber: 'TKT-003',
      regionKey: 'North',
      assignedTeamKey: 'TEAM_NORTH_TSS',
      projectKey: 'PROJ-CRM',
      customerKey: 'CTIN',
      createdByEmail: 'user2@ctin.vn',
      participantEmails: ['user1@ctin.vn'],
    },
  ];

  public constructor(public assignments: PermissionAssignment[] = []) {}

  public getEffectiveScope(): EffectiveDataScopeExpression {
    return this.evaluator.evaluateScope(this.assignments);
  }

  public getIssues(): DataScopeEvaluationIssue[] {
    return this.getEffectiveScope().issues;
  }

  public getFilteredTickets(): IDataScopePreviewTicket[] {
    const scope = this.getEffectiveScope();
    return this.mockTickets.filter((ticket) =>
      TicketDataScopeFilterEngine.matchesTicket(ticket, this.selectedUserContext.userEmail, scope)
    );
  }

  public getLogicalFilterDescription(): string {
    return TicketDataScopeFilterEngine.describeLogicalFilter(
      this.selectedUserContext.userEmail,
      this.getEffectiveScope()
    );
  }
}
