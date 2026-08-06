import {
  DataScopePreviewQueryBuilder,
  escapeDataScopePreviewODataLiteral,
} from '../../../../src/features/supportAccess/repositories/DataScopePreviewQueryBuilder';
import type { IDataScopePreviewResolvedScope } from '../../../../src/features/supportAccess/repositories/DataScopePreviewQueryBuilder';
import type { EffectiveDataScopeExpression } from '../../../../src/features/supportAccess/domain/models';

const scope = (overrides: Partial<EffectiveDataScopeExpression> = {}): EffectiveDataScopeExpression => ({
  isSystemAdmin: false,
  all: false,
  keyedScopes: {},
  dynamicScopes: [],
  sources: [],
  issues: [],
  ...overrides,
});

const emptyResolved: IDataScopePreviewResolvedScope = {
  customerIds: [], projectIds: [], teamIds: [], participantTicketIds: [],
};

describe('DataScopePreviewQueryBuilder', () => {
  const builder = new DataScopePreviewQueryBuilder();

  it('uses Id gt 0 for All and combines all server-filtered scope kinds with OR', () => {
    expect(builder.ticket(scope({ all: true }), '', emptyResolved)).toBe('Id gt 0');
    expect(builder.ticket(scope({ dynamicScopes: ['Own', 'Assigned', 'Participating'] }), "Người'Dùng@ctin.vn", {
      customerIds: [12], projectIds: [22], teamIds: [32], participantTicketIds: [42],
    })).toBe(
      "(CustomerId eq 12 or ProjectId eq 22 or AssignedTeamId eq 32 or Id eq 42 or " +
      "Author/EMail eq 'Người''Dùng@ctin.vn' or PrimaryAssignee/EMail eq 'Người''Dùng@ctin.vn')",
    );
  });

  it('escapes lookup text and fails closed for a scope without resolved constraints', () => {
    expect(escapeDataScopePreviewODataLiteral("O'Brien")).toBe("O''Brien");
    expect(builder.lookup('CustomerCode', ["O'Brien"])).toBe("CustomerCode eq 'O''Brien'");
    expect(() => builder.ticket(scope(), 'user@ctin.vn', emptyResolved)).toThrow('DATA_SCOPE_PREVIEW_QUERY_DENIED');
  });

  it('enforces the 100-value guard for lookup and numeric filters', () => {
    expect(() => builder.lookup('CustomerCode', Array.from({ length: 101 }, (_, index) => `CUS-${index}`)))
      .toThrow('DATA_SCOPE_PREVIEW_FILTER_LIMIT');
    expect(() => builder.ticket(scope(), 'user@ctin.vn', {
      ...emptyResolved,
      customerIds: Array.from({ length: 101 }, (_, index) => index + 1),
    })).toThrow('DATA_SCOPE_PREVIEW_FILTER_LIMIT');
    expect(() => builder.ticket(scope(), 'user@ctin.vn', {
      customerIds: Array.from({ length: 50 }, (_, index) => index + 1),
      projectIds: Array.from({ length: 51 }, (_, index) => index + 51),
      teamIds: [], participantTicketIds: [],
    })).toThrow('DATA_SCOPE_PREVIEW_FILTER_LIMIT');
  });
});
