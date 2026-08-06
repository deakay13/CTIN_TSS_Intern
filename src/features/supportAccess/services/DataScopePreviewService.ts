import { DataScopeEvaluator } from '../domain/evaluators/DataScopeEvaluator';
import { TicketDataScopeFilterEngine } from '../domain/evaluators/TicketDataScopeFilterEngine';
import type { EffectiveDataScopeExpression, PermissionAssignment } from '../domain/models';
import type {
  IDataScopePreviewDataSource,
  IDataScopePreviewPage,
} from './IDataScopePreviewDataSource';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface IDataScopePreviewEvaluation {
  effectiveScope: EffectiveDataScopeExpression;
  issues: EffectiveDataScopeExpression['issues'];
  canLoad: boolean;
  hasDynamicScope: boolean;
  isTestUserEmailRequired: boolean;
  isTestUserEmailValid: boolean;
  logicalFilterDescription: string;
}

export class DataScopePreviewService {
  private readonly evaluator = new DataScopeEvaluator();

  public constructor(private readonly dataSource: IDataScopePreviewDataSource) {}

  public evaluate(assignment: PermissionAssignment | null, testUserEmail: string): IDataScopePreviewEvaluation {
    const scope = this.evaluator.evaluateScope(assignment ? [assignment] : []);
    const normalizedEmail = testUserEmail.trim().toLowerCase();
    const hasDynamicScope = scope.dynamicScopes.length > 0;
    const isTestUserEmailValid = EMAIL_PATTERN.test(normalizedEmail);
    const canLoad = Boolean(
      assignment && assignment.isActive && scope.issues.length === 0 && (!hasDynamicScope || isTestUserEmailValid),
    );
    return {
      effectiveScope: scope,
      issues: scope.issues,
      canLoad,
      hasDynamicScope,
      isTestUserEmailRequired: Boolean(assignment && assignment.principalType !== 'User' && hasDynamicScope),
      isTestUserEmailValid,
      logicalFilterDescription: !assignment
        ? 'CHƯA CHỌN GÁN QUYỀN'
        : !assignment.isActive || scope.issues.length > 0
          ? 'DENY'
          : hasDynamicScope && !isTestUserEmailValid
            ? 'CẦN TÀI KHOẢN KIỂM THỬ'
            : TicketDataScopeFilterEngine.describeLogicalFilter(normalizedEmail, scope),
    };
  }

  public async loadPage(
    assignment: PermissionAssignment,
    testUserEmail: string,
    continuationToken?: string,
    signal?: AbortSignal,
  ): Promise<IDataScopePreviewPage> {
    const evaluation = this.evaluate(assignment, testUserEmail);
    if (!evaluation.canLoad) throw new Error('DATA_SCOPE_PREVIEW_UNAVAILABLE');
    return this.dataSource.loadPage({
      effectiveScope: evaluation.effectiveScope,
      testUserEmail: testUserEmail.trim().toLowerCase(),
      continuationToken,
      signal,
    });
  }
}

export default DataScopePreviewService;
