import { DataScopeEvaluationIssue, EffectiveDataScopeExpression, PermissionAssignment } from '../../domain/models';
import { DataScopeEvaluator } from '../../domain/evaluators/DataScopeEvaluator';
import { IDataScopePreviewTicket, TicketDataScopeFilterEngine } from '../../domain/evaluators/TicketDataScopeFilterEngine';

const MAX_KEYED_SCOPE_PREVIEW_TICKETS = 10;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class DataScopeManagerViewModel {
  private readonly evaluator = new DataScopeEvaluator();
  private readonly effectiveScope: EffectiveDataScopeExpression;
  public readonly mockTickets: IDataScopePreviewTicket[];

  public constructor(
    public readonly assignment: PermissionAssignment | null,
    public readonly testUserEmail: string,
    previewTickets?: IDataScopePreviewTicket[],
  ) {
    this.effectiveScope = this.evaluator.evaluateScope(assignment ? [assignment] : []);
    this.mockTickets = previewTickets || this.createPreviewTickets();
  }

  public getEffectiveScope(): EffectiveDataScopeExpression {
    return this.effectiveScope;
  }

  public getIssues(): DataScopeEvaluationIssue[] {
    return this.getEffectiveScope().issues;
  }

  public getFilteredTickets(): IDataScopePreviewTicket[] {
    if (!this.canSimulate()) return [];
    const filtered = this.mockTickets.filter((ticket) =>
      TicketDataScopeFilterEngine.matchesTicket(ticket, this.getNormalizedTestUserEmail(), this.effectiveScope)
    );
    console.log(
      '[DATA_SCOPE_DEBUG] DataScopeManagerViewModel.getFilteredTickets:',
      JSON.stringify(
        {
          testUserEmail: this.getNormalizedTestUserEmail(),
          effectiveScope: this.effectiveScope,
          rawMockTickets: this.mockTickets,
          filteredTickets: filtered.map((t) => ({
            id: t.id,
            ticketNumber: t.ticketNumber,
            createdByEmail: t.createdByEmail,
            primaryAssigneeEmail: t.primaryAssigneeEmail,
            participantEmails: t.participantEmails,
            regionKey: t.regionKey,
            projectKey: t.projectKey,
          })),
        },
        null,
        2
      )
    );
    return filtered;
  }

  public getLogicalFilterDescription(): string {
    if (!this.assignment) return 'CHƯA CHỌN GÁN QUYỀN';
    if (!this.assignment.isActive || this.getIssues().length > 0) return 'DENY';
    if (this.hasDynamicScope() && !this.isTestUserEmailValid()) return 'CẦN TÀI KHOẢN KIỂM THỬ';
    return TicketDataScopeFilterEngine.describeLogicalFilter(
      this.getNormalizedTestUserEmail(),
      this.effectiveScope,
    );
  }

  public hasDynamicScope(): boolean {
    return this.effectiveScope.dynamicScopes.length > 0;
  }

  public isTestUserEmailRequired(): boolean {
    return Boolean(this.assignment && this.assignment.principalType !== 'User' && this.hasDynamicScope());
  }

  public isTestUserEmailValid(): boolean {
    return EMAIL_PATTERN.test(this.getNormalizedTestUserEmail());
  }

  private canSimulate(): boolean {
    return Boolean(
      this.assignment &&
      this.assignment.isActive &&
      this.getIssues().length === 0 &&
      (!this.hasDynamicScope() || this.isTestUserEmailValid()),
    );
  }

  private getNormalizedTestUserEmail(): string {
    return this.testUserEmail.trim().toLowerCase();
  }

  private createPreviewTickets(): IDataScopePreviewTicket[] {
    const subjectEmail = this.getNormalizedTestUserEmail() || 'nguoi-dung-mo-phong@ctin.vn';
    if (!this.assignment || !this.assignment.isActive || this.getIssues().length > 0) {
      return this.createBaselineTickets(subjectEmail);
    }

    if (this.effectiveScope.all) {
      return this.createBaselineTickets(subjectEmail);
    }

    const dynamicScope = this.effectiveScope.dynamicScopes[0];
    if (dynamicScope) {
      return this.createDynamicScopeTickets(dynamicScope, subjectEmail);
    }

    const keyedScope = Object.entries(this.effectiveScope.keyedScopes)[0] as [
      'Region' | 'Team' | 'Project' | 'Customer',
      string[],
    ] | undefined;
    if (keyedScope) {
      return this.createKeyedScopeTickets(keyedScope[0], keyedScope[1], subjectEmail);
    }

    return this.createBaselineTickets(subjectEmail);
  }

  private createBaselineTickets(subjectEmail: string): IDataScopePreviewTicket[] {
    return [
      this.createTicket(1, { regionKey: 'North', assignedTeamKey: 'TEAM_NORTH_L1', projectKey: 'PRJ_TSS_01', customerKey: 'CTIN', createdByEmail: subjectEmail }),
      this.createTicket(2, { regionKey: 'Central', assignedTeamKey: 'TEAM_CENTRAL_L1', projectKey: 'PRJ_TSS_02', customerKey: 'VNPT', primaryAssigneeEmail: subjectEmail }),
      this.createTicket(3, { regionKey: 'South', assignedTeamKey: 'TEAM_SOUTH_L1', projectKey: 'PRJ_TSS_01', customerKey: 'CTIN', participantEmails: [subjectEmail] }),
    ];
  }

  private createKeyedScopeTickets(
    scopeType: 'Region' | 'Team' | 'Project' | 'Customer',
    keys: string[],
    subjectEmail: string,
  ): IDataScopePreviewTicket[] {
    const fieldByScope: Record<typeof scopeType, keyof IDataScopePreviewTicket> = {
      Region: 'regionKey',
      Team: 'assignedTeamKey',
      Project: 'projectKey',
      Customer: 'customerKey',
    };
    const previewKeys = keys.slice(0, MAX_KEYED_SCOPE_PREVIEW_TICKETS);
    const matchedTickets = previewKeys.map((key, index) => this.createTicket(index + 1, {
      [fieldByScope[scopeType]]: key,
    }));
    let controlKey = `KHONG_KHOP_${scopeType}`;
    while (keys.some((key) => key.trim().toLowerCase() === controlKey.toLowerCase())) {
      controlKey = `${controlKey}_X`;
    }
    return matchedTickets.concat(this.createTicket(previewKeys.length + 1, {
      [fieldByScope[scopeType]]: controlKey,
      createdByEmail: 'nguoi-khac@ctin.vn',
      primaryAssigneeEmail: 'nguoi-khac@ctin.vn',
      participantEmails: ['nguoi-khac@ctin.vn'],
    }));
  }

  private createDynamicScopeTickets(
    scopeType: 'Own' | 'Assigned' | 'Participating',
    subjectEmail: string,
  ): IDataScopePreviewTicket[] {
    const matchingOverrides: Partial<IDataScopePreviewTicket> = {
      Own: { createdByEmail: subjectEmail },
      Assigned: { primaryAssigneeEmail: subjectEmail },
      Participating: { participantEmails: [subjectEmail] },
    }[scopeType];
    const nonMatchingOverrides = {
      createdByEmail: 'nguoi-khac@ctin.vn',
      primaryAssigneeEmail: 'nguoi-khac@ctin.vn',
      participantEmails: ['nguoi-khac@ctin.vn'],
    };
    return [
      this.createTicket(1, matchingOverrides),
      this.createTicket(2, nonMatchingOverrides),
      this.createTicket(3, nonMatchingOverrides),
    ];
  }

  private createTicket(
    number: number,
    overrides: Partial<IDataScopePreviewTicket> = {},
  ): IDataScopePreviewTicket {
    return {
      id: `preview-${number}`,
      ticketNumber: `TKT-MP-${String(number).padStart(3, '0')}`,
      regionKey: 'North',
      assignedTeamKey: 'TEAM_NORTH_L1',
      projectKey: 'PRJ_TSS_01',
      customerKey: 'CTIN',
      createdByEmail: 'nguoi-khac@ctin.vn',
      primaryAssigneeEmail: 'nguoi-khac@ctin.vn',
      participantEmails: ['nguoi-khac@ctin.vn'],
      ...overrides,
    };
  }
}
