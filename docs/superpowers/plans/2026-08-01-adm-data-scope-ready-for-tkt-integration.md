# ADM Data Scope Ready for TKT Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hoàn thiện phía ADM cho đúng tám Data Scope, fail-closed khi cấu hình lỗi, có preview trung thực và contract ổn định để nhánh TKT tích hợp sau này mà không sửa bất kỳ file TKT nào.

**Architecture:** `supportAccess` sở hữu typed Data Scope contract, validator, evaluator và authorization policy thuần. ADM UI dùng chung contract này để tạo assignment và preview bằng resource fixture; production OData và mapping Ticket được hoãn cho nhánh TKT. Principal membership được caller truyền vào `AuthorizationService`, giữ service không truy vấn repository của feature khác.

**Tech Stack:** SPFx 1.20, React 17.0.1, TypeScript 4.7.4, Fluent UI v8, Jest 29 + ts-jest, react-test-renderer 17.

**Design:** [`docs/superpowers/specs/2026-08-01-adm-data-scope-ready-for-tkt-integration-design.md`](../specs/2026-08-01-adm-data-scope-ready-for-tkt-integration-design.md)

## Global Constraints

- Không sửa `src/features/tickets/**` hoặc `test/features/tickets/**`.
- Không sửa Ticket SharePoint schema, repository, workflow, UI, environment variables hoặc production OData.
- Chỉ hỗ trợ tám Data Scope của `ADM-FR-08`: `All`, `Region`, `Team`, `Project`, `Customer`, `Own`, `Assigned`, `Participating`.
- `Assigned` chỉ khớp Primary Assignee; không khớp membership của Support Team.
- `Participating` trong ADM khớp `participantEmails`; nhánh TKT sẽ tổng hợp assignee, collaborators và Worklog actors.
- Mọi JSON lỗi hoặc assignment không hợp lệ phải fail-closed và tạo diagnostic; không fallback sang `All`.
- Giữ tương thích React 17, TypeScript 4.7 và Fluent UI v8; không thêm dependency.
- UI thay đổi phải có checkpoint mobile `<= 768px`, tablet `769px–1024px`, desktop `>= 1025px`.
- Tuân thủ `.agents/rules/*.md`, đặc biệt nhãn UI thuần Tiếng Việt và phân biệt action button với status badge.
- Bảo toàn thay đổi worktree hiện có trong `CreateAssignmentDialog.tsx`; đọc diff trước khi sửa.
- Không chạy `git add`, `git commit`, `git push` hoặc thao tác Git làm đổi trạng thái nếu người dùng không yêu cầu rõ ràng trong turn thực thi. Mỗi task chỉ cung cấp suggested commit message để bàn giao.

---

## File Structure

### Files tạo mới

- `src/features/supportAccess/domain/policies/DataScopeConfigValidator.ts` — parse, validate và normalize `DataScopeJson`.
- `src/features/supportAccess/ui/dataScopeOptions.ts` — single source of truth cho tám preset/dropdown labels ADM.
- `test/features/supportAccess/domain/DataScopeConfigValidator.test.ts` — contract/validation tests.
- `test/features/supportAccess/ui/dataScopeOptions.test.ts` — kiểm tra đủ tám preset và JSON chuẩn.
- `test/features/supportAccess/ui/CreateAssignmentDialog.test.ts` — kiểm tra save bị chặn khi JSON sai và normalized JSON được gửi khi hợp lệ; file `.test.ts` dùng `React.createElement` vì Jest hiện không match `.test.tsx`.

### Files sửa chính

- `src/features/supportAccess/constants/index.ts` — constants tám Data Scope, tách khỏi routing scope.
- `src/features/supportAccess/domain/models/DataScope.ts` — typed config, effective expression, diagnostic, resource snapshot.
- `src/features/supportAccess/domain/models/Principal.ts` — `IAuthorizationPrincipalContext`.
- `src/features/supportAccess/domain/evaluators/DataScopeEvaluator.ts` — dùng validator, union và diagnostic.
- `src/features/supportAccess/domain/evaluators/PrincipalResolver.ts` — resolver thuần từ principal context, bỏ dependency repository liên feature.
- `src/features/supportAccess/domain/evaluators/TicketDataScopeFilterEngine.ts` — delegate matcher sang policy, bỏ production-OData claim, sinh mô tả logic preview.
- `src/features/supportAccess/domain/policies/AuthorizationPolicy.ts` — xử lý đủ tám scope trên resource snapshot.
- `src/features/supportAccess/domain/policies/GranularAccessPolicy.ts` — compatibility facade gọi validator typed.
- `src/features/supportAccess/domain/policies/index.ts` — export validator.
- `src/features/supportAccess/services/AuthorizationService.ts` — nhận principal context và resource snapshot.
- `src/features/supportAccess/repositories/mock/MockPermissionAssignmentRepository.ts` — dùng constants mới.
- `src/features/supportAccess/ui/viewmodels/PermissionAssignmentViewModel.ts` — default JSON chuẩn và pre-save validation.
- `src/features/supportAccess/ui/viewmodels/PermissionPreviewViewModel.ts` — gọi `AuthorizationService` bằng principal context.
- `src/features/supportAccess/ui/viewmodels/DataScopeManagerViewModel.ts` — nhận assignments thật, expose issues và mô tả logic.
- `src/features/supportAccess/ui/components/CreateAssignmentDialog.tsx` — đủ tám preset, typed validation, responsive controls.
- `src/features/supportAccess/ui/components/DataScopeFormDialog.tsx` — dùng cùng options/validator.
- `src/features/supportAccess/ui/components/DataScopePreviewPanel.tsx` — ghi nhãn mock, hiển thị diagnostic, không gọi chuỗi là production OData.
- `src/features/supportAccess/ui/components/PermissionMatrixTable.tsx` — render keyed scope tổng quát và diagnostic count nếu cần để không che scope Team/Project/Customer.
- `src/features/supportOrganization/pages/AdmHubPage.tsx` — truyền assignments đã load vào preview; không tạo VM preview rỗng độc lập.
- Các test hiện có dưới `test/features/supportAccess/**` — cập nhật `issues: []`, field names và service signature.

---

### Task 1: Canonical Data Scope Contract and Typed Validator

**Files:**
- Modify: `src/features/supportAccess/constants/index.ts:10-22`
- Modify: `src/features/supportAccess/domain/models/DataScope.ts:3-32`
- Create: `src/features/supportAccess/domain/policies/DataScopeConfigValidator.ts`
- Modify: `src/features/supportAccess/domain/policies/GranularAccessPolicy.ts:8-24`
- Modify: `src/features/supportAccess/domain/policies/index.ts`
- Test: `test/features/supportAccess/domain/DataScopeConfigValidator.test.ts`
- Test: `test/features/supportAccess/domain/models.test.ts`

**Interfaces:**
- Produces: `DATA_SCOPE_TYPES`, `DataScopeType`, `RawDataScopeConfig`, `DataScopeConfigValidator.parse(json)`, `DataScopeValidationResult`, `DataScopeEvaluationIssue`, `IDataScopeResourceSnapshot`.
- Consumes: `PrincipalType` from the existing domain model.

- [ ] **Step 1: Write failing validator tests**

Create `test/features/supportAccess/domain/DataScopeConfigValidator.test.ts` with table-driven coverage:

```typescript
import { DataScopeConfigValidator } from '../../../../src/features/supportAccess/domain/policies/DataScopeConfigValidator';

describe('DataScopeConfigValidator', () => {
  it.each(['All', 'Own', 'Assigned', 'Participating'])(
    'accepts dynamic/all scope %s without keys',
    (scopeType) => {
      const result = DataScopeConfigValidator.parse(JSON.stringify({ scopeType }));
      expect(result).toEqual({ isValid: true, config: { scopeType } });
    }
  );

  it.each(['Region', 'Team', 'Project', 'Customer'])(
    'accepts keyed scope %s and normalizes keys',
    (scopeType) => {
      const result = DataScopeConfigValidator.parse(JSON.stringify({
        scopeType,
        keys: [' KEY_A ', 'key_a', 'KEY_B'],
      }));
      expect(result).toEqual({
        isValid: true,
        config: { scopeType, keys: ['KEY_A', 'KEY_B'] },
      });
    }
  );

  it.each([
    ['', 'EMPTY_JSON'],
    ['INVALID_JSON', 'INVALID_JSON'],
    ['{"all":true}', 'UNKNOWN_SCOPE_TYPE'],
    ['{"scopeType":"Technology","keys":["IP"]}', 'UNKNOWN_SCOPE_TYPE'],
    ['{"scopeType":"Team"}', 'MISSING_KEYS'],
    ['{"scopeType":"Region","keys":[]}', 'MISSING_KEYS'],
    ['{"scopeType":"Own","keys":["X"]}', 'UNEXPECTED_KEYS'],
  ])('rejects %s with %s', (json, expectedCode) => {
    const result = DataScopeConfigValidator.parse(json);
    expect(result.isValid).toBe(false);
    if (!result.isValid) expect(result.issue.code).toBe(expectedCode);
  });
});
```

- [ ] **Step 2: Run the validator test and confirm RED**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/supportAccess/domain/DataScopeConfigValidator.test.ts
```

Expected: FAIL because `DataScopeConfigValidator` and the new typed result do not exist.

- [ ] **Step 3: Define the canonical constants and models**

Replace the authorization-specific `SCOPE_TYPES` contract with:

```typescript
export const DATA_SCOPE_TYPES = {
  ALL: 'All',
  REGION: 'Region',
  TEAM: 'Team',
  PROJECT: 'Project',
  CUSTOMER: 'Customer',
  OWN: 'Own',
  ASSIGNED: 'Assigned',
  PARTICIPATING: 'Participating',
} as const;

export type DataScopeType = typeof DATA_SCOPE_TYPES[keyof typeof DATA_SCOPE_TYPES];

export const KEYED_DATA_SCOPE_TYPES = [
  DATA_SCOPE_TYPES.REGION,
  DATA_SCOPE_TYPES.TEAM,
  DATA_SCOPE_TYPES.PROJECT,
  DATA_SCOPE_TYPES.CUSTOMER,
] as const;

export const DYNAMIC_DATA_SCOPE_TYPES = [
  DATA_SCOPE_TYPES.OWN,
  DATA_SCOPE_TYPES.ASSIGNED,
  DATA_SCOPE_TYPES.PARTICIPATING,
] as const;
```

Update `DataScope.ts` with these exact shapes:

```typescript
import type { DataScopeType } from '../../constants';

export interface RawDataScopeConfig {
  scopeType: DataScopeType;
  keys?: string[];
}

export type DataScopeIssueCode =
  | 'EMPTY_JSON'
  | 'INVALID_JSON'
  | 'INVALID_SHAPE'
  | 'UNKNOWN_SCOPE_TYPE'
  | 'INVALID_KEYS'
  | 'MISSING_KEYS'
  | 'UNEXPECTED_KEYS';

export interface DataScopeConfigIssue {
  code: DataScopeIssueCode;
  message: string;
}

export type DataScopeValidationResult =
  | { isValid: true; config: RawDataScopeConfig }
  | { isValid: false; issue: DataScopeConfigIssue };

export interface DataScopeEvaluationIssue extends DataScopeConfigIssue {
  assignmentId: number | string;
}

export interface IDataScopeResourceSnapshot {
  id: number | string;
  regionKey?: string;
  assignedTeamKey?: string;
  projectKey?: string;
  customerKey?: string;
  createdByEmail?: string;
  primaryAssigneeEmail?: string;
  participantEmails?: string[];
}
```

Restrict `EffectiveDataScopeExpression.keyedScopes` to `Region`, `Team`, `Project`, `Customer`, keep dynamic scopes as the three dynamic values, and add `issues: DataScopeEvaluationIssue[]`.

- [ ] **Step 4: Implement the typed validator**

Create `DataScopeConfigValidator.ts` with a single public entry point:

```typescript
import {
  DATA_SCOPE_TYPES,
  DYNAMIC_DATA_SCOPE_TYPES,
  KEYED_DATA_SCOPE_TYPES,
  type DataScopeType,
} from '../../constants';
import type {
  DataScopeIssueCode,
  DataScopeValidationResult,
  RawDataScopeConfig,
} from '../models';

const DATA_SCOPE_VALUES = Object.values(DATA_SCOPE_TYPES) as DataScopeType[];

const invalid = (
  code: DataScopeIssueCode,
  message: string
): DataScopeValidationResult => ({ isValid: false, issue: { code, message } });

export class DataScopeConfigValidator {
  public static parse(json: string): DataScopeValidationResult {
    if (!json || !json.trim()) return invalid('EMPTY_JSON', 'Cấu hình phạm vi dữ liệu không được để trống.');

    let value: unknown;
    try {
      value = JSON.parse(json);
    } catch {
      return invalid('INVALID_JSON', 'Cấu hình phạm vi dữ liệu không phải JSON hợp lệ.');
    }

    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return invalid('INVALID_SHAPE', 'Cấu hình phạm vi dữ liệu phải là một JSON object.');
    }

    const record = value as Record<string, unknown>;
    if (typeof record.scopeType !== 'string' || DATA_SCOPE_VALUES.indexOf(record.scopeType as DataScopeType) < 0) {
      return invalid('UNKNOWN_SCOPE_TYPE', 'Loại phạm vi dữ liệu không được hỗ trợ.');
    }

    const scopeType = record.scopeType as DataScopeType;
    if ((KEYED_DATA_SCOPE_TYPES as readonly string[]).indexOf(scopeType) >= 0) {
      if (!Array.isArray(record.keys) || record.keys.some((key) => typeof key !== 'string')) {
        return invalid('INVALID_KEYS', 'Danh sách khóa phạm vi phải là mảng chuỗi.');
      }
      const seen = new Set<string>();
      const keys = (record.keys as string[]).map((key) => key.trim()).filter((key) => {
        const normalized = key.toLowerCase();
        if (!key || seen.has(normalized)) return false;
        seen.add(normalized);
        return true;
      });
      if (keys.length === 0) return invalid('MISSING_KEYS', 'Phạm vi theo khóa phải có ít nhất một giá trị.');
      return { isValid: true, config: { scopeType, keys } as RawDataScopeConfig };
    }

    if (Object.prototype.hasOwnProperty.call(record, 'keys')) {
      return invalid('UNEXPECTED_KEYS', 'Phạm vi động hoặc toàn hệ thống không nhận danh sách khóa.');
    }
    return { isValid: true, config: { scopeType } };
  }
}
```

- [ ] **Step 5: Delegate the existing compatibility policy to the validator**

Keep the existing public method but make it use the canonical parser:

```typescript
public static validateDataScopeJson(dataScopeJson: string): { isValid: boolean; errorMessage?: string } {
  const result = DataScopeConfigValidator.parse(dataScopeJson);
  return result.isValid
    ? { isValid: true }
    : { isValid: false, errorMessage: result.issue.message };
}
```

Export `DataScopeConfigValidator` from `domain/policies/index.ts`.

- [ ] **Step 6: Run focused tests and typecheck**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/supportAccess/domain/DataScopeConfigValidator.test.ts test/features/supportAccess/domain/models.test.ts
npx tsc --noEmit
```

Expected: PASS, exit code `0` for both commands.

- [ ] **Step 7: Review checkpoint**

Run `git diff --check` and inspect only Task 1 files. Suggested commit message if the user later authorizes a commit: `feat(adm): define canonical data scope contract`.

---

### Task 2: Evaluator Diagnostics and Fail-Closed Union

**Files:**
- Modify: `src/features/supportAccess/domain/evaluators/DataScopeEvaluator.ts:1-87`
- Modify: `test/features/supportAccess/domain/DataScopeEvaluator.test.ts:1-66`
- Modify: `test/features/supportAccess/domain/models.test.ts`
- Modify: `test/features/supportAccess/ui/PermissionPreviewViewModel.test.ts`
- Modify: any supportAccess test fixture constructing `EffectiveDataScopeExpression`

**Interfaces:**
- Consumes: `DataScopeConfigValidator.parse(json)` and the Task 1 models.
- Produces: `DataScopeEvaluator.evaluateScope(assignments): EffectiveDataScopeExpression` with `issues` populated.

- [ ] **Step 1: Extend evaluator tests to cover diagnostics and all keyed scopes**

Add these assertions to `DataScopeEvaluator.test.ts`:

```typescript
it('unions all four keyed scope types and records no issues', () => {
  const assignments = [
    assignment(1, { scopeType: 'Region', keys: ['MB'] }),
    assignment(2, { scopeType: 'Team', keys: ['TEAM_A'] }),
    assignment(3, { scopeType: 'Project', keys: ['P01'] }),
    assignment(4, { scopeType: 'Customer', keys: ['C01'] }),
  ];
  const result = evaluator.evaluateScope(assignments);
  expect(result.keyedScopes).toEqual({
    Region: ['MB'], Team: ['TEAM_A'], Project: ['P01'], Customer: ['C01'],
  });
  expect(result.issues).toEqual([]);
});

it('fails closed and emits diagnostics for invalid assignments', () => {
  const result = evaluator.evaluateScope([
    assignment(10, { scopeType: 'All' }),
    { ...assignment(11, { scopeType: 'Own' }), dataScopeJson: '{"all":true}' },
    { ...assignment(12, { scopeType: 'Own' }), dataScopeJson: 'INVALID_JSON' },
  ]);
  expect(result.all).toBe(true);
  expect(result.sources.map((source) => source.assignmentId)).toEqual([10]);
  expect(result.issues).toEqual([
    expect.objectContaining({ assignmentId: 11, code: 'UNKNOWN_SCOPE_TYPE' }),
    expect.objectContaining({ assignmentId: 12, code: 'INVALID_JSON' }),
  ]);
});
```

Define a local typed `assignment(id, config)` helper in the test instead of duplicating full objects.

- [ ] **Step 2: Run the evaluator test and confirm RED**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/supportAccess/domain/DataScopeEvaluator.test.ts
```

Expected: FAIL because the evaluator does not return `issues` and still parses JSON directly.

- [ ] **Step 3: Implement validator-driven evaluation**

Replace direct `JSON.parse` with:

```typescript
const issues: DataScopeEvaluationIssue[] = [];

for (const assignment of assignments) {
  if (!assignment.isActive) continue;
  const validation = DataScopeConfigValidator.parse(assignment.dataScopeJson);
  if (!validation.isValid) {
    issues.push({ assignmentId: assignment.id, ...validation.issue });
    continue;
  }

  const { scopeType, keys = [] } = validation.config;
  sources.push({
    assignmentId: assignment.id,
    principalType: assignment.principalType,
    principalKey: assignment.principalKey,
    permissionSetCode: assignment.permissionSetCode,
    grantedScopeType: scopeType,
    grantedKeys: keys.length ? keys : undefined,
  });

  if (scopeType === DATA_SCOPE_TYPES.ALL) hasAllScope = true;
  else if ((DYNAMIC_DATA_SCOPE_TYPES as readonly string[]).indexOf(scopeType) >= 0) {
    dynamicScopesSet.add(scopeType as 'Own' | 'Assigned' | 'Participating');
  } else {
    const target = keyedScopesMap[scopeType] || new Map<string, string>();
    keys.forEach((key) => target.set(key.toLowerCase(), key));
    keyedScopesMap[scopeType] = target;
  }
}
```

Return `issues` with the effective expression. Use `Map<string, string>` rather than `Set<string>` so case-insensitive dedupe keeps a stable display value.

- [ ] **Step 4: Update all effective-scope fixtures**

Add `issues: []` to every literal `EffectiveDataScopeExpression` under `test/features/supportAccess/**`. Do not weaken the type by making `issues` optional.

- [ ] **Step 5: Run supportAccess domain tests and typecheck**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/supportAccess/domain test/features/supportAccess/evaluators
npx tsc --noEmit
```

Expected: PASS, exit code `0`.

- [ ] **Step 6: Review checkpoint**

Confirm invalid assignments never enter `sources`. Suggested commit message: `feat(adm): evaluate data scopes with fail-closed diagnostics`.

---

### Task 3: Unified Eight-Scope Authorization Policy and Preview Matcher

**Files:**
- Modify: `src/features/supportAccess/domain/policies/AuthorizationPolicy.ts:1-71`
- Modify: `src/features/supportAccess/domain/evaluators/TicketDataScopeFilterEngine.ts:1-127`
- Modify: `test/features/supportAccess/domain/AuthorizationPolicy.test.ts:1-103`
- Modify: `test/features/supportAccess/evaluators/TicketDataScopeFilterEngine.test.ts:1-77`

**Interfaces:**
- Consumes: `IDataScopeResourceSnapshot`, `EffectiveDataScopeExpression`.
- Produces: `AuthorizationPolicy.isResourceAllowed(resource, scope, currentUserEmail)` and `TicketDataScopeFilterEngine.describeLogicalFilter(...)`.

- [ ] **Step 1: Rewrite policy tests around the generic resource contract**

Use one base expression and explicit allow/deny table:

```typescript
const emptyScope = (): EffectiveDataScopeExpression => ({
  isSystemAdmin: false,
  all: false,
  keyedScopes: {},
  dynamicScopes: [],
  sources: [],
  issues: [],
});

it.each([
  ['Region', { regionKey: 'MB' }, { Region: ['mb'] }],
  ['Team', { assignedTeamKey: 'TEAM_A' }, { Team: ['team_a'] }],
  ['Project', { projectKey: 'P01' }, { Project: ['p01'] }],
  ['Customer', { customerKey: 'C01' }, { Customer: ['c01'] }],
])('allows keyed scope %s case-insensitively', (_name, resourceFields, keyedScopes) => {
  const scope = { ...emptyScope(), keyedScopes } as EffectiveDataScopeExpression;
  expect(policy.isResourceAllowed({ id: 1, ...resourceFields }, scope, 'user@ctin.vn')).toBe(true);
});

it('does not treat assigned Team membership as Assigned', () => {
  const scope: EffectiveDataScopeExpression = {
    ...emptyScope(),
    dynamicScopes: ['Assigned'],
  };
  const resource = { id: 1, assignedTeamKey: 'TEAM_A' };
  expect(policy.isResourceAllowed(resource, scope, 'member@ctin.vn')).toBe(false);
});

it('allows Assigned only for the primary assignee', () => {
  const scope: EffectiveDataScopeExpression = {
    ...emptyScope(),
    dynamicScopes: ['Assigned'],
  };
  expect(policy.isResourceAllowed(
    { id: 1, primaryAssigneeEmail: 'AGENT@CTIN.VN' }, scope, 'agent@ctin.vn'
  )).toBe(true);
});

it('allows Participating from participantEmails', () => {
  const scope: EffectiveDataScopeExpression = {
    ...emptyScope(),
    dynamicScopes: ['Participating'],
  };
  expect(policy.isResourceAllowed(
    { id: 1, participantEmails: ['COLLAB@CTIN.VN'] }, scope, 'collab@ctin.vn'
  )).toBe(true);
});
```

Add corresponding deny tests for missing or mismatched values and retain System Admin/All/OR coverage.

- [ ] **Step 2: Run policy tests and confirm RED**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/supportAccess/domain/AuthorizationPolicy.test.ts
```

Expected: FAIL because the policy lacks Team and uses the old Ticket-specific field names.

- [ ] **Step 3: Implement the generic policy**

Replace `TicketEntitySample` with `IDataScopeResourceSnapshot` and implement:

```typescript
const equalsNormalized = (left?: string, right?: string): boolean =>
  Boolean(left && right && left.trim().toLowerCase() === right.trim().toLowerCase());

const includesNormalized = (values: string[] | undefined, candidate?: string): boolean =>
  Boolean(candidate && values?.some((value) => equalsNormalized(value, candidate)));

public isResourceAllowed(
  resource: IDataScopeResourceSnapshot,
  effectiveScope: EffectiveDataScopeExpression,
  currentUserEmail: string
): boolean {
  if (effectiveScope.isSystemAdmin || effectiveScope.all) return true;
  if (includesNormalized(effectiveScope.keyedScopes.Region, resource.regionKey)) return true;
  if (includesNormalized(effectiveScope.keyedScopes.Team, resource.assignedTeamKey)) return true;
  if (includesNormalized(effectiveScope.keyedScopes.Project, resource.projectKey)) return true;
  if (includesNormalized(effectiveScope.keyedScopes.Customer, resource.customerKey)) return true;
  if (effectiveScope.dynamicScopes.includes('Own') && equalsNormalized(resource.createdByEmail, currentUserEmail)) return true;
  if (effectiveScope.dynamicScopes.includes('Assigned') && equalsNormalized(resource.primaryAssigneeEmail, currentUserEmail)) return true;
  if (effectiveScope.dynamicScopes.includes('Participating') &&
      resource.participantEmails?.some((email) => equalsNormalized(email, currentUserEmail))) return true;
  return false;
}
```

- [ ] **Step 4: Make the preview engine delegate to the policy**

Keep `TicketDataScopeFilterEngine` only as an ADM preview adapter. Define its preview item as:

```typescript
export interface IDataScopePreviewTicket extends IDataScopeResourceSnapshot {
  ticketNumber: string;
}
```

Implement `matchesTicket` by delegating to `AuthorizationPolicy.isResourceAllowed`. Remove the Team-membership branch from Assigned.

Replace `buildODataFilter` with a non-production method:

```typescript
public static describeLogicalFilter(
  currentUserEmail: string,
  scope: EffectiveDataScopeExpression
): string {
  if (scope.isSystemAdmin || scope.all) return 'ALL';
  const clauses: string[] = [];
  Object.entries(scope.keyedScopes).forEach(([type, keys]) => {
    (keys || []).forEach((key) => clauses.push(`${type}=${key}`));
  });
  if (scope.dynamicScopes.includes('Own')) clauses.push(`Own=${currentUserEmail}`);
  if (scope.dynamicScopes.includes('Assigned')) clauses.push(`Assigned=${currentUserEmail}`);
  if (scope.dynamicScopes.includes('Participating')) clauses.push(`Participating=${currentUserEmail}`);
  return clauses.length ? clauses.join(' OR ') : 'DENY';
}
```

This output is a logical description, not OData. It must not contain `AssignedTeamCode`, `AssignedTo/EMail`, `ProjectKey eq` or other SharePoint field syntax.

- [ ] **Step 5: Update filter-engine tests**

Cover all eight scope types through the delegate and assert:

```typescript
expect(TicketDataScopeFilterEngine.describeLogicalFilter('user@ctin.vn', participatingScope))
  .toBe('Participating=user@ctin.vn');
expect(TicketDataScopeFilterEngine.describeLogicalFilter('user@ctin.vn', deniedScope))
  .toBe('DENY');
```

Delete assertions expecting hard-coded production OData field names.

- [ ] **Step 6: Run policy/engine tests and typecheck**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/supportAccess/domain/AuthorizationPolicy.test.ts test/features/supportAccess/evaluators/TicketDataScopeFilterEngine.test.ts
npx tsc --noEmit
```

Expected: PASS.

- [ ] **Step 7: Review checkpoint**

Search for the removed unsafe semantics:

```powershell
rg -n "AssignedTeamCode|AssignedTo/EMail|dynamicScopes\.includes\('Assigned'\).*team" src/features/supportAccess test/features/supportAccess
```

Expected: no production-OData or Assigned-by-Team match remains. Suggested commit message: `fix(adm): enforce canonical data scope semantics`.

---

### Task 4: Explicit Principal Context in AuthorizationService

**Files:**
- Modify: `src/features/supportAccess/domain/models/Principal.ts:1-7`
- Modify: `src/features/supportAccess/domain/evaluators/PrincipalResolver.ts:1-106`
- Modify: `src/features/supportAccess/services/AuthorizationService.ts:1-100`
- Modify: `src/features/supportAccess/ui/viewmodels/PermissionPreviewViewModel.ts:1-35`
- Modify: `test/features/supportAccess/domain/PrincipalResolver.test.ts`
- Modify: `test/features/supportAccess/domain/evaluators/PrincipalResolverRbacIntegration.test.ts`
- Modify: `test/features/supportAccess/services/AuthorizationService.test.ts`
- Modify: `test/features/supportAccess/ui/PermissionPreviewViewModel.test.ts`

**Interfaces:**
- Consumes: Task 1/3 contracts and existing permission repositories.
- Produces: `IAuthorizationPrincipalContext`, `PrincipalResolver.resolvePrincipals(context)`, `AuthorizationService.getEffectiveDataScope(context, actionCode)`, `AuthorizationService.isResourceAllowed(resource, context, actionCode)`.

- [ ] **Step 1: Add failing principal-context tests**

Add to `PrincipalResolver.test.ts`:

```typescript
it('resolves User, M365 Group and Support Team principals from caller context', () => {
  const principals = new PrincipalResolver().resolvePrincipals({
    userEmail: 'USER@CTIN.VN',
    m365GroupIds: ['GROUP-1'],
    supportTeamKeys: ['TEAM_A'],
  });
  expect(principals.map((principal) => `${principal.type}:${principal.key}`)).toEqual([
    'User:user@ctin.vn',
    'M365Group:GROUP-1',
    'SupportTeam:TEAM_A',
  ]);
});
```

Add to `AuthorizationService.test.ts`:

```typescript
it('includes an active SupportTeam assignment supplied by principal context', async () => {
  await assignmentRepo.createAssignment({
    principalKey: 'TEAM_A',
    principalType: 'SupportTeam',
    permissionSetId: 2,
    permissionSetCode: 'TKT_AGENT',
    dataScopeJson: '{"scopeType":"Team","keys":["TEAM_A"]}',
    isActive: true,
  });
  const scope = await service.getEffectiveDataScope({
    userEmail: 'member@ctin.vn',
    m365GroupIds: [],
    supportTeamKeys: ['TEAM_A'],
  }, 'ticket.read');
  expect(scope.keyedScopes.Team).toEqual(['TEAM_A']);
});
```

- [ ] **Step 2: Run tests and confirm RED**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/supportAccess/domain/PrincipalResolver.test.ts test/features/supportAccess/services/AuthorizationService.test.ts
```

Expected: FAIL because the service still accepts positional user/group arguments and passes an empty Team list.

- [ ] **Step 3: Define and use `IAuthorizationPrincipalContext`**

Add to `Principal.ts`:

```typescript
export interface IAuthorizationPrincipalContext {
  userEmail: string;
  m365GroupIds: string[];
  supportTeamKeys: string[];
  isSiteAdminFallback?: boolean;
}
```

Change the resolver to:

```typescript
public resolvePrincipals(context: IAuthorizationPrincipalContext): Principal[] {
  const principals: Principal[] = [];
  const email = context.userEmail.trim().toLowerCase();
  if (email) principals.push({ type: 'User', key: email, displayName: email });
  context.m365GroupIds.forEach((key) => {
    if (key.trim()) principals.push({ type: 'M365Group', key: key.trim(), displayName: key.trim() });
  });
  context.supportTeamKeys.forEach((key) => {
    if (key.trim()) principals.push({ type: 'SupportTeam', key: key.trim(), displayName: key.trim() });
  });
  return principals;
}
```

Remove the `ISupportTeamRepository` import and repository-backed `resolvePrincipalsForUser` path. Rewrite `PrincipalResolverRbacIntegration.test.ts` as a pure contract test using explicit `supportTeamKeys`; do not import `supportOrganization` repositories from supportAccess tests.

- [ ] **Step 4: Change AuthorizationService signatures**

Use these signatures:

```typescript
public async getEffectiveDataScope(
  context: IAuthorizationPrincipalContext,
  actionCode: string
): Promise<EffectiveDataScopeExpression>

public async isResourceAllowed(
  resource: IDataScopeResourceSnapshot,
  context: IAuthorizationPrincipalContext,
  actionCode: string
): Promise<boolean>
```

Inside `getEffectiveDataScope`, call `resolvePrincipals(context)`, use `context.isSiteAdminFallback === true`, and use `context.userEmail` for bootstrap source. `isResourceAllowed` calls Task 3 policy with `context.userEmail`.

- [ ] **Step 5: Update ADM preview callers**

Change `PermissionPreviewViewModel.loadUserPreview` to build:

```typescript
const context: IAuthorizationPrincipalContext = {
  userEmail: email,
  m365GroupIds,
  supportTeamKeys,
};
results[code] = await this.authService.getEffectiveDataScope(context, code);
```

Keep `supportTeamKeys` optional at the ViewModel boundary with default `[]` for the existing UI.

- [ ] **Step 6: Run all supportAccess service/principal tests and typecheck**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/supportAccess/services/AuthorizationService.test.ts test/features/supportAccess/domain/PrincipalResolver.test.ts test/features/supportAccess/domain/evaluators/PrincipalResolverRbacIntegration.test.ts test/features/supportAccess/ui/PermissionPreviewViewModel.test.ts
npx tsc --noEmit
```

Expected: PASS.

- [ ] **Step 7: Confirm feature dependency removal**

Run:

```powershell
rg -n "supportOrganization" src/features/supportAccess/domain src/features/supportAccess/services test/features/supportAccess/domain
```

Expected: no `supportOrganization` repository import in domain/service/principal tests.

- [ ] **Step 8: Review checkpoint**

Suggested commit message: `refactor(adm): pass resolved principals into authorization`.

---

### Task 5: Canonical ADM Presets and Validated Assignment Save

**Files:**
- Create: `src/features/supportAccess/ui/dataScopeOptions.ts`
- Modify: `src/features/supportAccess/ui/components/CreateAssignmentDialog.tsx:33-41,82-205,456-529`
- Modify: `src/features/supportAccess/ui/components/DataScopeFormDialog.tsx:24-34,149-245`
- Modify: `src/features/supportAccess/ui/viewmodels/PermissionAssignmentViewModel.ts:51-82`
- Modify: `src/features/supportAccess/repositories/mock/MockPermissionAssignmentRepository.ts:1-24`
- Create: `test/features/supportAccess/ui/dataScopeOptions.test.ts`
- Create: `test/features/supportAccess/ui/CreateAssignmentDialog.test.ts`
- Modify: `test/features/supportAccess/ui/PermissionAssignmentViewModel.test.ts:30-65`

**Interfaces:**
- Consumes: `DATA_SCOPE_TYPES`, `DataScopeConfigValidator.parse`.
- Produces: `DATA_SCOPE_PRESETS`, `DATA_SCOPE_DROPDOWN_OPTIONS`, validated normalized JSON passed to repository.

- [ ] **Step 1: Preserve the existing worktree edit**

Run before editing:

```powershell
git diff -- src/features/supportAccess/ui/components/CreateAssignmentDialog.tsx
```

Expected: existing uncommitted conversion from legacy JSON to `scopeType` JSON. Incorporate those lines; do not overwrite or reset them.

- [ ] **Step 2: Write failing option tests**

Create `dataScopeOptions.test.ts`:

```typescript
import { DATA_SCOPE_PRESETS } from '../../../../src/features/supportAccess/ui/dataScopeOptions';

describe('DATA_SCOPE_PRESETS', () => {
  it('exposes the eight canonical scopes in the agreed order', () => {
    expect(DATA_SCOPE_PRESETS.map((preset) => preset.scopeType)).toEqual([
      'All', 'Region', 'Team', 'Project', 'Customer', 'Own', 'Assigned', 'Participating',
    ]);
  });

  it('uses the correct labels for Assigned and Participating', () => {
    expect(DATA_SCOPE_PRESETS.find((item) => item.scopeType === 'Assigned')?.label)
      .toBe('Ticket được giao cho tôi');
    expect(DATA_SCOPE_PRESETS.find((item) => item.scopeType === 'Participating')?.label)
      .toBe('Ticket tôi tham gia');
  });

  it('stores canonical JSON for every preset', () => {
    DATA_SCOPE_PRESETS.forEach((preset) => {
      expect(JSON.parse(preset.value).scopeType).toBe(preset.scopeType);
    });
  });
});
```

- [ ] **Step 3: Run option tests and confirm RED**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/supportAccess/ui/dataScopeOptions.test.ts
```

Expected: FAIL because `dataScopeOptions.ts` does not exist.

- [ ] **Step 4: Implement shared preset/dropdown metadata**

Create:

```typescript
import { DATA_SCOPE_TYPES, type DataScopeType } from '../constants';

export interface IDataScopePreset {
  scopeType: DataScopeType;
  label: string;
  icon: string;
  value: string;
}

export const DATA_SCOPE_PRESETS: readonly IDataScopePreset[] = [
  { scopeType: DATA_SCOPE_TYPES.ALL, label: 'Toàn hệ thống', icon: 'Globe', value: '{"scopeType":"All"}' },
  { scopeType: DATA_SCOPE_TYPES.REGION, label: 'Theo khu vực', icon: 'MapPin', value: '{"scopeType":"Region","keys":["North","South"]}' },
  { scopeType: DATA_SCOPE_TYPES.TEAM, label: 'Theo Đội HTKT', icon: 'Group', value: '{"scopeType":"Team","keys":["TEAM_NORTH_L1"]}' },
  { scopeType: DATA_SCOPE_TYPES.PROJECT, label: 'Theo dự án', icon: 'ProjectCollection', value: '{"scopeType":"Project","keys":["PRJ_TSS_01"]}' },
  { scopeType: DATA_SCOPE_TYPES.CUSTOMER, label: 'Theo khách hàng', icon: 'Org', value: '{"scopeType":"Customer","keys":["CTIN"]}' },
  { scopeType: DATA_SCOPE_TYPES.OWN, label: 'Ticket do tôi tạo', icon: 'UserFollowed', value: '{"scopeType":"Own"}' },
  { scopeType: DATA_SCOPE_TYPES.ASSIGNED, label: 'Ticket được giao cho tôi', icon: 'Contact', value: '{"scopeType":"Assigned"}' },
  { scopeType: DATA_SCOPE_TYPES.PARTICIPATING, label: 'Ticket tôi tham gia', icon: 'People', value: '{"scopeType":"Participating"}' },
] as const;

export const DATA_SCOPE_DROPDOWN_OPTIONS = DATA_SCOPE_PRESETS.map((preset) => ({
  key: preset.scopeType,
  text: preset.label,
}));
```

- [ ] **Step 5: Make CreateAssignmentDialog validate and normalize before save**

Replace local `PRESETS` with `DATA_SCOPE_PRESETS`. In `handleSave`:

```typescript
const validation = DataScopeConfigValidator.parse(dataScopeJson.trim() || '{"scopeType":"All"}');
if (!validation.isValid) {
  setValidationError(validation.issue.message);
  return;
}
const formattedScopeJson = JSON.stringify(validation.config);
```

Pass only `formattedScopeJson` to `onSave`. Style preset controls as crisp outline buttons with selected state using solid `#0078d4` background and white text/icon; unselected buttons use white background and visible border/shadow, not pastel badge styling.

- [ ] **Step 6: Apply the same contract to DataScopeFormDialog**

Use `DATA_SCOPE_DROPDOWN_OPTIONS`, typed `DataScopeType` state, keyed types from `KEYED_DATA_SCOPE_TYPES`, and `DataScopeConfigValidator.parse`. Use Vietnamese-only labels:

```typescript
label="Loại phạm vi dữ liệu"
aria-label="Loại phạm vi dữ liệu"
```

Do not delete the component even though it is currently not mounted.

- [ ] **Step 7: Validate again in PermissionAssignmentViewModel**

Defense in depth at the use-case boundary:

```typescript
const rawScope = params.dataScopeJson || '{"scopeType":"All"}';
const validation = DataScopeConfigValidator.parse(rawScope);
if (!validation.isValid) throw new Error(validation.issue.message);

const newAssignment = await this.assignmentRepo.createAssignment({
  ...params,
  dataScopeJson: JSON.stringify(validation.config),
  isActive: true,
});
```

Update mock assignments and tests to use `DATA_SCOPE_TYPES` and canonical JSON. Remove all `{"all":true}` values in `src/features/supportAccess` and `test/features/supportAccess` except validator tests that intentionally assert rejection.

- [ ] **Step 8: Add component save tests**

Create a `.test.ts` using `React.createElement` and mock the core modal as a transparent wrapper. Test that invalid JSON does not call `onSave`, and a valid Team JSON calls:

```typescript
expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
  dataScopeJson: '{"scopeType":"Team","keys":["TEAM_A"]}',
}));
```

Use the existing `CreateAssignmentDialog` props with one permission set and one principal suggestion; do not depend on DOM layout.

- [ ] **Step 9: Run UI/ViewModel tests and typecheck**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/supportAccess/ui/dataScopeOptions.test.ts test/features/supportAccess/ui/CreateAssignmentDialog.test.ts test/features/supportAccess/ui/PermissionAssignmentViewModel.test.ts
npx tsc --noEmit
```

Expected: PASS.

- [ ] **Step 10: Review checkpoint**

Run:

```powershell
rg -n '"all"\s*:\s*true|Ticket cho Team|Technology \(|Severity \(|SLA \(' src/features/supportAccess test/features/supportAccess
```

Expected: only intentional validator-test legacy input may remain. Suggested commit message: `feat(adm): validate assignment data scope presets`.

---

### Task 6: Honest ADM Preview Using Loaded Assignments

**Files:**
- Modify: `src/features/supportAccess/ui/viewmodels/DataScopeManagerViewModel.ts:1-34`
- Modify: `src/features/supportAccess/ui/components/DataScopePreviewPanel.tsx:39-233`
- Modify: `src/features/supportAccess/ui/components/PermissionMatrixTable.tsx:30-61`
- Modify: `src/features/supportOrganization/pages/AdmHubPage.tsx:38-42,112-114,320-334`
- Modify: `test/features/supportAccess/ui/DataScopeManagerViewModel.test.ts:1-42`
- Modify: `test/features/supportAccess/ui/PermissionPreviewViewModel.test.ts`

**Interfaces:**
- Consumes: real `PermissionAssignment[]` already loaded by `PermissionAssignmentViewModel`; Task 2 effective expression; Task 3 preview matcher.
- Produces: `DataScopeManagerViewModel(assignments)`, `getIssues()`, `getLogicalFilterDescription()` and `DataScopePreviewPanel` with `assignments` prop.

- [ ] **Step 1: Write failing ViewModel tests**

Replace constructor-less setup with explicit assignments:

```typescript
it('evaluates the assignments supplied by ADM', () => {
  const vm = new DataScopeManagerViewModel([
    assignment(1, { scopeType: 'Region', keys: ['North'] }),
  ]);
  expect(vm.getFilteredTickets().every((ticket) => ticket.regionKey === 'North')).toBe(true);
  expect(vm.getLogicalFilterDescription()).toBe('Region=North');
});

it('exposes invalid assignment diagnostics', () => {
  const vm = new DataScopeManagerViewModel([
    { ...assignment(2, { scopeType: 'All' }), dataScopeJson: '{"all":true}' },
  ]);
  expect(vm.getIssues()).toEqual([
    expect.objectContaining({ assignmentId: 2, code: 'UNKNOWN_SCOPE_TYPE' }),
  ]);
  expect(vm.getLogicalFilterDescription()).toBe('DENY');
});
```

- [ ] **Step 2: Run ViewModel tests and confirm RED**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/supportAccess/ui/DataScopeManagerViewModel.test.ts
```

Expected: FAIL because the VM owns an empty mutable assignment array and exposes OData naming.

- [ ] **Step 3: Refactor the preview ViewModel**

Use constructor injection and canonical preview fields:

```typescript
public constructor(public assignments: PermissionAssignment[] = []) {}

public getIssues(): DataScopeEvaluationIssue[] {
  return this.getEffectiveScope().issues;
}

public getLogicalFilterDescription(): string {
  return TicketDataScopeFilterEngine.describeLogicalFilter(
    this.selectedUserContext.userEmail,
    this.getEffectiveScope()
  );
}
```

Update mock resources to `IDataScopePreviewTicket` fields: `regionKey`, `assignedTeamKey`, `projectKey`, `customerKey`, `createdByEmail`, `primaryAssigneeEmail`, `participantEmails`.

- [ ] **Step 4: Pass real ADM assignments into preview**

Change `DataScopePreviewPanel` props:

```typescript
export interface IDataScopePreviewPanelProps {
  isOpen: boolean;
  onDismiss: () => void;
  assignments: PermissionAssignment[];
}
```

Inside the component:

```typescript
const viewModel = React.useMemo(
  () => new DataScopeManagerViewModel(assignments),
  [assignments]
);
```

In `AdmHubPage`, remove the independent `new DataScopeManagerViewModel()` and pass:

```typescript
<DataScopePreviewPanel
  isOpen={isDataScopePanelOpen}
  onDismiss={() => setIsDataScopePanelOpen(false)}
  assignments={assignmentVM.assignments}
/>
```

- [ ] **Step 5: Make preview copy honest and show diagnostics**

Replace OData wording with:

```text
Biểu thức lọc logic mô phỏng
Dữ liệu Ticket bên dưới là dữ liệu mô phỏng; chưa kết nối truy vấn TKT production.
```

Render one warning `MessageBar` when `viewModel.getIssues().length > 0`, including count and assignment IDs. Do not render raw JSON.

Update `PermissionMatrixTable` so its summary checks all keyed scope entries, not only Region. Display `Phạm vi theo khóa: Team=..., Project=...` and show an issue count when present.

- [ ] **Step 6: Run preview tests and typecheck**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/supportAccess/ui/DataScopeManagerViewModel.test.ts test/features/supportAccess/ui/PermissionPreviewViewModel.test.ts
npx tsc --noEmit
```

Expected: PASS.

- [ ] **Step 7: Review checkpoint**

Run:

```powershell
rg -n "OData|AssignedTeamCode|AssignedTo/EMail" src/features/supportAccess/ui src/features/supportAccess/domain/evaluators
```

Expected: no UI claim that the preview expression is production OData and no hard-coded TKT internal fields. Suggested commit message: `feat(adm): preview effective data scope assignments`.

---

### Task 7: Responsive ADM UI Checkpoints

**Files:**
- Modify: `src/features/supportAccess/ui/components/CreateAssignmentDialog.tsx`
- Modify: `src/features/supportAccess/ui/components/DataScopePreviewPanel.tsx`
- Test: `test/features/supportAccess/ui/CreateAssignmentDialog.test.ts`
- Evidence: capture screenshots or record manual checkpoint results in the implementation handoff; do not create files under repository root.

**Interfaces:**
- Consumes: Task 5 preset metadata and existing core `Modal`/Fluent UI components.
- Produces: responsive preset grid/footer and preview panel at all three project breakpoints.

- [ ] **Step 1: Add responsive layout classes and CSS**

Use stable class names instead of relying only on nested inline styles:

```css
.adm-data-scope-presets {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

@media (max-width: 1024px) {
  .adm-data-scope-presets { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (max-width: 768px) {
  .adm-data-scope-presets { grid-template-columns: 1fr; }
  .adm-data-scope-footer { flex-direction: column-reverse; align-items: stretch; }
  .adm-data-scope-footer button { width: 100%; }
}
```

For `DataScopePreviewPanel`, keep width `100%` on mobile, a bounded `min(720px, 92vw)` tablet width, and the existing `640px`/maximized behavior on desktop. Ensure JSON/logic text uses `overflowWrap: 'anywhere'` and no horizontal page overflow.

- [ ] **Step 2: Extend component tests with stable class assertions**

In `CreateAssignmentDialog.test.ts`, assert the rendered tree contains `adm-data-scope-presets` and `adm-data-scope-footer`, and contains exactly eight preset action controls. Keep the test `.ts` and use `React.createElement`.

- [ ] **Step 3: Run UI tests**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/supportAccess/ui/CreateAssignmentDialog.test.ts test/features/supportAccess/ui/dataScopeOptions.test.ts
```

Expected: PASS.

- [ ] **Step 4: Perform the three visual checkpoints**

Open the ADM assignment dialog and preview panel at:

- mobile: `390 × 844`;
- tablet: `834 × 1112`;
- desktop: `1440 × 900`.

At each size verify: no horizontal scrollbar, all eight presets visible, footer actions reachable, focus outline visible, JSON editor remains within modal, preview warning and mock label readable. Record pass/fail in the implementation handoff with screenshot paths if screenshots are captured.

- [ ] **Step 5: Review checkpoint**

Suggested commit message: `style(adm): make data scope controls responsive`.

---

### Task 8: Full Verification and TKT Boundary Guard

**Files:**
- Verify all Task 1–7 files.
- Do not create or modify any TKT file.

**Interfaces:**
- Consumes: all preceding deliverables.
- Produces: verified ADM-ready handoff and a precise deferred TKT integration note.

- [ ] **Step 1: Run all supportAccess tests**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/supportAccess
```

Expected: all suites and tests PASS, exit code `0`.

- [ ] **Step 2: Run the full Jest suite**

Run:

```powershell
npm test -- --runInBand
```

Expected: full suite PASS, exit code `0`. If an unrelated pre-existing failure occurs, record its exact suite/test and prove the focused supportAccess suite remains green; do not edit unrelated features.

- [ ] **Step 3: Run typecheck and production build**

Run:

```powershell
npx tsc --noEmit
npm run build
```

Expected: both commands exit `0`.

- [ ] **Step 4: Check formatting and unintended files**

Run:

```powershell
git diff --check
git status --short
git diff --name-only -- src/features/tickets test/features/tickets
```

Expected:

- `git diff --check` prints nothing;
- status contains only intended ADM/supportAccess/spec/plan files plus the preserved pre-existing `CreateAssignmentDialog.tsx` modification now incorporated;
- the TKT-specific diff command prints nothing.

- [ ] **Step 5: Verify forbidden dependency and legacy-contract absence**

Run:

```powershell
rg -n "src/features/tickets|@features/tickets|AssignedTeamCode|AssignedTo/EMail" src/features/supportAccess test/features/supportAccess
rg -n '"all"\s*:\s*true|"keyedScopes"\s*:' src/features/supportAccess test/features/supportAccess
```

Expected: no TKT import/internal-field guess; legacy JSON appears only in tests explicitly verifying rejection.

- [ ] **Step 6: Re-check GitNexus availability without indexing**

Call `mcp__gitnexus__list_repos`. If `ctin-tss` is indexed, run `query`, `context`, upstream `impact` for `AuthorizationService` and `DataScopeEvaluator`, then `detect_changes(scope: "all")`. If it remains absent, state that limitation in the handoff and do not run `gitnexus analyze` automatically.

- [ ] **Step 7: Prepare the handoff**

Report:

- exact files changed;
- focused/full test counts and command exit codes;
- typecheck/build result;
- mobile/tablet/desktop checkpoint results;
- confirmation that TKT directories are untouched;
- deferred TKT contract: production resource mapping, query filtering, action authorization, participation aggregation and query/service parity tests.

Use the completion wording: **“ADM Data Scope engine complete, pending TKT integration.”** Do not claim `ADM-FR-08 end-to-end complete`.

- [ ] **Step 8: Suggested integration commit only if explicitly authorized**

Suggested commit message: `feat(adm): prepare data scope engine for TKT integration`. Do not stage or commit without a new explicit user instruction.
