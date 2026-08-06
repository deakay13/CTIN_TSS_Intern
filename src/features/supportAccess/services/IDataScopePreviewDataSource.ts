import type { EffectiveDataScopeExpression } from '../domain/models';
import type { IDataScopePreviewTicket } from '../domain/evaluators/TicketDataScopeFilterEngine';

export interface IDataScopePreviewLoadRequest {
  effectiveScope: EffectiveDataScopeExpression;
  testUserEmail: string;
  continuationToken?: string;
  signal?: AbortSignal;
}

export interface IDataScopePreviewPage {
  tickets: readonly IDataScopePreviewTicket[];
  continuationToken?: string;
}

export interface IDataScopePreviewDataSource {
  loadPage(request: IDataScopePreviewLoadRequest): Promise<IDataScopePreviewPage>;
}
